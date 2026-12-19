import { digest, verifyPassword, createSession } from "./auth.js";

const ROLES = new Set(["owner", "admin", "manager"]);

function bearer(req) {
  const value = String(req.headers.authorization || "");
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}

async function transaction(pool, callback) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function currentAdmin(req, pool) {
  const token = bearer(req);
  if (!token) return null;
  const result = await pool.query(
    `SELECT c.id,c.email,c.name,c.phone,c.role,s.token_hash AS "tokenHash"
     FROM customer_sessions s JOIN customers c ON c.id=s.customer_id
     WHERE s.token_hash=$1 AND s.expires_at>NOW() AND s.revoked_at IS NULL
       AND c.is_active=TRUE AND c.role=ANY($2::text[])`,
    [digest(token), [...ROLES]]
  );
  return result.rows[0] || null;
}

function forbidden(res, json) {
  json(res, 403, { error: { code: "ADMIN_ACCESS_REQUIRED", message: "Недостаточно прав для этого действия" } });
}

async function productRows(pool, id = null) {
  const where = id ? "WHERE p.id=$1" : "";
  const values = id ? [id] : [];
  return pool.query(
    `SELECT p.id,p.sku,p.title,p.brand,p.description,
      (p.price_kopecks/100.0)::float8 AS price,
      COALESCE((p.old_price_kopecks/100.0)::float8,0) AS "oldPrice",
      p.image_url AS image,p.is_active AS "isActive",c.slug AS category,
      p.metadata->>'material' AS material,
      COALESCE(v.variants,'[]'::jsonb) AS variants
     FROM products p LEFT JOIN categories c ON c.id=p.category_id
     LEFT JOIN LATERAL (
       SELECT jsonb_agg(jsonb_build_object('id',pv.id,'sku',pv.sku,'label',pv.label,
         'stock',pv.stock_quantity,'reserved',pv.reserved_quantity,'allowBackorder',pv.allow_backorder,
         'isActive',pv.is_active) ORDER BY pv.created_at) AS variants
       FROM product_variants pv WHERE pv.product_id=p.id
     ) v ON TRUE
     ${where} ORDER BY p.created_at DESC`,
    values
  );
}

function mapAdminOrder(row) {
  return {
    ...row,
    number: String(row.number),
    total: Number(row.total),
    customer: row.customer || {},
    items: row.items || []
  };
}

export async function handleAdmin({ req, res, pool, pathname, method, body, json }) {
  if (!pathname.startsWith("/api/v1/admin")) return false;

  if (pathname === "/api/v1/admin/login" && method === "POST") {
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const result = await pool.query(
      "SELECT id,email,name,phone,role,password_hash AS \"passwordHash\" FROM customers WHERE email=$1 AND is_active=TRUE",
      [email]
    );
    const user = result.rows[0];
    if (!user || !ROLES.has(user.role) || !(await verifyPassword(password,user.passwordHash))) {
      json(res, 401, { error: { code: "INVALID_ADMIN_CREDENTIALS", message: "Неверные данные входа или нет доступа к панели" } });
      return true;
    }
    const token = await transaction(pool, async (client) => {
      const sessionToken = await createSession(client,user.id);
      await client.query(
        "INSERT INTO audit_logs (actor_id,action,entity_type,entity_id) VALUES ($1,'admin.login','customer',$2)",
        [user.id,user.id]
      );
      return sessionToken;
    });
    delete user.passwordHash;
    json(res, 200, { token, admin: user });
    return true;
  }

  const token = bearer(req);
  if (pathname === "/api/v1/admin/logout" && method === "POST") {
    if (token) await pool.query("UPDATE customer_sessions SET revoked_at=NOW() WHERE token_hash=$1 AND revoked_at IS NULL",[digest(token)]);
    json(res, 200, { ok: true });
    return true;
  }

  const admin = await currentAdmin(req,pool);
  if (!admin) {
    json(res, 401, { error: { code: "ADMIN_AUTH_REQUIRED", message: "Войдите в панель управления" } });
    return true;
  }

  if (pathname === "/api/v1/admin/me" && method === "GET") {
    json(res, 200, { admin: { id:admin.id,email:admin.email,name:admin.name,phone:admin.phone,role:admin.role } });
    return true;
  }

  if (pathname === "/api/v1/admin/overview" && method === "GET") {
    const [stats, recent, lowStock, settings] = await Promise.all([
      pool.query(`SELECT
        (SELECT COUNT(*)::int FROM orders) AS orders,
        (SELECT COUNT(*)::int FROM orders WHERE status IN ('pending','processing')) AS "pendingOrders",
        (SELECT COUNT(*)::int FROM customers WHERE role='customer') AS customers,
        (SELECT COUNT(*)::int FROM products WHERE is_active=TRUE) AS products,
        (SELECT COUNT(*)::int FROM reviews WHERE status='moderation') AS moderation,
        (SELECT COUNT(*)::int FROM contact_messages WHERE status='new') AS "newMessages",
        (SELECT COALESCE(SUM(total_kopecks),0)::float8/100 FROM orders WHERE payment_status='paid') AS revenue`),
      pool.query(`SELECT o.order_number AS number,o.created_at AS "createdAt",
        o.customer_snapshot AS customer,(o.total_kopecks/100.0)::float8 AS total,o.status
        FROM orders o ORDER BY o.created_at DESC LIMIT 8`),
      pool.query(`SELECT p.title,p.sku,pv.label AS variant,
        GREATEST(0,pv.stock_quantity-pv.reserved_quantity) AS stock
        FROM product_variants pv JOIN products p ON p.id=pv.product_id
        WHERE p.is_active=TRUE AND pv.is_active=TRUE
          AND pv.stock_quantity-pv.reserved_quantity <= COALESCE(
            (SELECT (value #>> '{}')::int FROM store_settings WHERE key='lowStockThreshold'),3)
        ORDER BY stock,p.title LIMIT 30`),
      pool.query("SELECT value FROM store_settings WHERE key='lowStockThreshold'")
    ]);
    const resultStats = stats.rows[0];
    resultStats.revenue = Number(resultStats.revenue);
    json(res,200,{stats:resultStats,recentOrders:recent.rows.map(mapAdminOrder),lowStock:lowStock.rows});
    return true;
  }

  if (pathname === "/api/v1/admin/products" && method === "GET") {
    const result = await productRows(pool);
    json(res,200,{items:result.rows});
    return true;
  }

  if (pathname === "/api/v1/admin/products" && method === "POST") {
    if (!["owner","admin"].includes(admin.role)) { forbidden(res,json); return true; }
    const title=String(body.title||"").trim(), sku=String(body.sku||"").trim(), brand=String(body.brand||"").trim();
    const price=Math.round(Number(body.price)*100), oldPrice=Math.round(Number(body.oldPrice||0)*100);
    const variants=Array.isArray(body.variants)?body.variants:[];
    if(title.length<2||title.length>240||sku.length<2||sku.length>80||!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(oldPrice)||oldPrice<0||!variants.length||variants.length>100){
      json(res,422,{error:{code:"INVALID_PRODUCT",message:"Проверьте название, артикул, цену и варианты товара"}});
      return true;
    }
    const result=await transaction(pool,async(client)=>{
      const category=body.category?await client.query("SELECT id FROM categories WHERE slug=$1",[String(body.category)]):{rows:[]};
      const metadata={material:String(body.material||"")};
      const inserted=await client.query(
        `INSERT INTO products(category_id,sku,title,brand,description,price_kopecks,old_price_kopecks,image_url,metadata,is_active)
         VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10) RETURNING id`,
        [category.rows[0]?.id||null,sku,title,brand,String(body.description||""),price,oldPrice||null,String(body.image||""),JSON.stringify(metadata),body.isActive!==false]
      );
      const productId=inserted.rows[0].id;
      for(let index=0;index<variants.length;index++){
        const variant=variants[index], label=String(variant.label||"").trim(), stock=Number(variant.stock);
        if(!label||label.length>120||!Number.isInteger(stock)||stock<0) throw Object.assign(new Error("Проверьте размеры и остатки"),{statusCode:422});
        await client.query(
          "INSERT INTO product_variants(product_id,sku,label,stock_quantity,allow_backorder) VALUES($1,$2,$3,$4,$5)",
          [productId,String(variant.sku||sku+"-"+(index+1)).slice(0,120),label,stock,variant.allowBackorder===true]
        );
      }
      await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,'admin.product.created','product',$2)",[admin.id,productId]);
      return productId;
    });
    const product=await productRows(pool,result);
    json(res,201,{item:product.rows[0]});
    return true;
  }

  const productMatch=pathname.match(/^\/api\/v1\/admin\/products\/([a-f0-9-]{36})$/i);
  if(productMatch&&method==="PATCH"){
    if(!["owner","admin"].includes(admin.role)){forbidden(res,json);return true;}
    const productId=productMatch[1];
    await transaction(pool,async(client)=>{
      const current=await client.query("SELECT * FROM products WHERE id=$1 FOR UPDATE",[productId]);
      if(!current.rows[0]) return null;
      const p=current.rows[0];
      const category=body.category?await client.query("SELECT id FROM categories WHERE slug=$1",[String(body.category)]):{rows:[{id:p.category_id}]};
      const price=body.price===undefined?Number(p.price_kopecks):Math.round(Number(body.price)*100);
      const oldPrice=body.oldPrice===undefined?Number(p.old_price_kopecks||0):Math.round(Number(body.oldPrice||0)*100);
      if(!Number.isSafeInteger(price)||price<0||!Number.isSafeInteger(oldPrice)||oldPrice<0) throw Object.assign(new Error("Некорректная цена"),{statusCode:422});
      const metadata={...(p.metadata||{}),material:body.material===undefined?(p.metadata?.material||""):String(body.material)};
      await client.query(
        `UPDATE products SET category_id=$2,sku=$3,title=$4,brand=$5,description=$6,price_kopecks=$7,
          old_price_kopecks=$8,image_url=$9,metadata=$10::jsonb,is_active=$11,updated_at=NOW() WHERE id=$1`,
        [productId,category.rows[0]?.id||null,body.sku===undefined?p.sku:String(body.sku),body.title===undefined?p.title:String(body.title),
          body.brand===undefined?p.brand:String(body.brand),body.description===undefined?p.description:String(body.description),
          price,oldPrice||null,body.image===undefined?p.image_url:String(body.image),JSON.stringify(metadata),body.isActive===undefined?p.is_active:Boolean(body.isActive)]
      );
      if(Array.isArray(body.variants)){
        const existing=await client.query("SELECT id,label,sku,reserved_quantity FROM product_variants WHERE product_id=$1 FOR UPDATE",[productId]);
        const used=new Set();
        for(let index=0;index<body.variants.length;index++){
          const variant=body.variants[index],label=String(variant.label||"").trim(),stock=Number(variant.stock);
          if(!label||label.length>120||!Number.isInteger(stock)||stock<0) throw Object.assign(new Error("Проверьте размеры и остатки"),{statusCode:422});
          const old=existing.rows.find((row)=>row.id===variant.id||(!variant.id&&row.label===label));
          if(old){
            if(stock<Number(old.reserved_quantity)) throw Object.assign(new Error("Остаток не может быть меньше уже зарезервированного количества"),{statusCode:409});
            used.add(old.id);
            await client.query("UPDATE product_variants SET label=$2,stock_quantity=$3,allow_backorder=$4,is_active=TRUE,updated_at=NOW() WHERE id=$1",[old.id,label,stock,variant.allowBackorder===true]);
          }else{
            await client.query("INSERT INTO product_variants(product_id,sku,label,stock_quantity,allow_backorder) VALUES($1,$2,$3,$4,$5)",
              [productId,String(variant.sku||p.sku+"-"+(index+1)).slice(0,120),label,stock,variant.allowBackorder===true]);
          }
        }
        for(const old of existing.rows) if(!used.has(old.id)&&!body.variants.some((v)=>v.id===old.id||(!v.id&&v.label===old.label))){
          await client.query("UPDATE product_variants SET is_active=FALSE,updated_at=NOW() WHERE id=$1",[old.id]);
        }
      }
      await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,'admin.product.updated','product',$2)",[admin.id,productId]);
    });
    const product=await productRows(pool,productId);
    if(!product.rows[0]){json(res,404,{error:{code:"PRODUCT_NOT_FOUND",message:"Товар не найден"}});return true;}
    json(res,200,{item:product.rows[0]});
    return true;
  }
  if(productMatch&&method==="DELETE"){
    if(!["owner","admin"].includes(admin.role)){forbidden(res,json);return true;}
    await transaction(pool,async(client)=>{
      await client.query("UPDATE products SET is_active=FALSE,updated_at=NOW() WHERE id=$1",[productMatch[1]]);
      await client.query("UPDATE product_variants SET is_active=FALSE,updated_at=NOW() WHERE product_id=$1",[productMatch[1]]);
      await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,'admin.product.archived','product',$2)",[admin.id,productMatch[1]]);
    });
    json(res,200,{ok:true});
    return true;
  }

  if(pathname==="/api/v1/admin/orders"&&method==="GET"){
    const result=await pool.query(`SELECT o.id,o.order_number AS number,o.status,o.payment_status AS "paymentStatus",
      (o.total_kopecks/100.0)::float8 AS total,o.created_at AS "createdAt",
      o.customer_snapshot AS customer,COALESCE(items.items,'[]'::jsonb) AS items
      FROM orders o LEFT JOIN LATERAL(SELECT jsonb_agg(jsonb_build_object('title',oi.title_snapshot,'variant',oi.variant_snapshot,
        'quantity',oi.quantity,'price',(oi.unit_price_kopecks/100.0)::float8) ORDER BY oi.id) AS items
        FROM order_items oi WHERE oi.order_id=o.id) items ON TRUE ORDER BY o.created_at DESC LIMIT 300`);
    json(res,200,{items:result.rows.map(mapAdminOrder)});
    return true;
  }
  const orderMatch=pathname.match(/^\/api\/v1\/admin\/orders\/([0-9]{1,20}|[a-f0-9-]{36})$/i);
  if(orderMatch&&method==="PATCH"){
    if(!["owner","admin","manager"].includes(admin.role)){forbidden(res,json);return true;}
    const status=String(body.status||"");
    if(!["pending","processing","shipped","completed","canceled"].includes(status)){
      json(res,422,{error:{code:"INVALID_ORDER_STATUS",message:"Недопустимый статус заказа"}});
      return true;
    }
    const updated=await transaction(pool,async(client)=>{
      const found=await client.query("SELECT * FROM orders WHERE id::text=$1 OR order_number::text=$1 FOR UPDATE",[orderMatch[1]]);
      const order=found.rows[0];
      if(!order) return null;
      if(status===order.status) return order.id;
      const transitions={pending:["processing","canceled"],processing:["shipped","canceled"],shipped:["completed"],completed:[],canceled:[]};
      if(!(transitions[order.status]||[]).includes(status)) throw Object.assign(new Error("Недопустимый переход статуса заказа"),{statusCode:409});
      if(status==="completed"&&order.payment_status!=="paid") throw Object.assign(new Error("Нельзя завершить заказ до подтверждения оплаты"),{statusCode:409});
      if(status==="canceled"){
        if(["paid","partially_refunded"].includes(order.payment_status)) throw Object.assign(new Error("Оплаченный заказ нельзя отменить без платёжного возврата"),{statusCode:409});
        if(!order.stock_released_at){
          const items=await client.query("SELECT variant_id,quantity FROM order_items WHERE order_id=$1 AND stock_deducted=TRUE AND variant_id IS NOT NULL",[order.id]);
          for(const item of items.rows) await client.query("UPDATE product_variants SET stock_quantity=stock_quantity+$2,updated_at=NOW() WHERE id=$1",[item.variant_id,item.quantity]);
        }
        await client.query("UPDATE orders SET status='canceled',stock_released_at=COALESCE(stock_released_at,NOW()),updated_at=NOW() WHERE id=$1",[order.id]);
      }else{
        await client.query("UPDATE orders SET status=$2,updated_at=NOW() WHERE id=$1",[order.id,status]);
      }
      await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,'admin.order.status_changed','order',$2)",[admin.id,order.id]);
      return order.id;
    });
    if(!updated){json(res,404,{error:{code:"ORDER_NOT_FOUND",message:"Заказ не найден"}});return true;}
    const result=await pool.query("SELECT order_number AS number,status,payment_status AS \"paymentStatus\" FROM orders WHERE id=$1",[updated]);
    json(res,200,{order:result.rows[0]});
    return true;
  }

  if(pathname==="/api/v1/admin/customers"&&method==="GET"){
    const result=await pool.query(`SELECT c.id,c.name,c.email,c.phone,c.role,c.created_at AS "createdAt",
      COUNT(o.id)::int AS "ordersCount",COALESCE(SUM(CASE WHEN o.payment_status='paid' THEN o.total_kopecks ELSE 0 END),0)::float8/100 AS "totalSpent"
      FROM customers c LEFT JOIN orders o ON o.customer_id=c.id WHERE c.role='customer'
      GROUP BY c.id ORDER BY c.created_at DESC LIMIT 500`);
    json(res,200,{items:result.rows});
    return true;
  }

  if(pathname==="/api/v1/admin/reviews"&&method==="GET"){
    const result=await pool.query("SELECT id,customer_name AS name,rating,body AS text,status,created_at AS \"createdAt\" FROM reviews ORDER BY created_at DESC LIMIT 300");
    json(res,200,{items:result.rows});
    return true;
  }
  const reviewMatch=pathname.match(/^\/api\/v1\/admin\/reviews\/([a-f0-9-]{36})$/i);
  if(reviewMatch&&method==="PATCH"){
    if(!["owner","admin","manager"].includes(admin.role)){forbidden(res,json);return true;}
    const status=String(body.status||"");
    if(!["published","rejected","moderation"].includes(status)){json(res,422,{error:{code:"INVALID_REVIEW_STATUS",message:"Недопустимый статус"}});return true;}
    await pool.query("UPDATE reviews SET status=$2,updated_at=NOW() WHERE id=$1",[reviewMatch[1],status]);
    json(res,200,{ok:true});
    return true;
  }

  if(pathname==="/api/v1/admin/messages"&&method==="GET"){
    const result=await pool.query("SELECT id,name,email,phone,message,status,created_at AS \"createdAt\" FROM contact_messages ORDER BY created_at DESC LIMIT 300");
    json(res,200,{items:result.rows});
    return true;
  }
  const messageMatch=pathname.match(/^\/api\/v1\/admin\/messages\/([a-f0-9-]{36})$/i);
  if(messageMatch&&method==="PATCH"){
    const status=String(body.status||"");
    if(!["new","in_progress","resolved","spam"].includes(status)){json(res,422,{error:{code:"INVALID_MESSAGE_STATUS",message:"Недопустимый статус"}});return true;}
    await pool.query("UPDATE contact_messages SET status=$2,updated_at=NOW() WHERE id=$1",[messageMatch[1],status]);
    json(res,200,{ok:true});
    return true;
  }

  if(pathname==="/api/v1/admin/subscriptions"&&method==="GET"){
    const result=await pool.query("SELECT id,email,format,news,created_at AS \"createdAt\" FROM subscriptions WHERE status='active' ORDER BY created_at DESC LIMIT 1000");
    json(res,200,{items:result.rows});
    return true;
  }
  const subscriptionMatch=pathname.match(/^\/api\/v1\/admin\/subscriptions\/([a-f0-9-]{36})$/i);
  if(subscriptionMatch&&method==="DELETE"){
    if(!["owner","admin"].includes(admin.role)){forbidden(res,json);return true;}
    await pool.query("UPDATE subscriptions SET status='unsubscribed',updated_at=NOW() WHERE id=$1",[subscriptionMatch[1]]);
    json(res,200,{ok:true});
    return true;
  }

  if(pathname==="/api/v1/admin/settings"&&method==="GET"){
    const result=await pool.query("SELECT key,value FROM store_settings");
    const settings=Object.fromEntries(result.rows.map((row)=>[row.key,row.value]));
    json(res,200,{settings:{
      storeName:settings.storeName||"AUREL",
      email:settings.email||"",
      phone:settings.phone||"",
      lowStockThreshold:Number(settings.lowStockThreshold??3)
    }});
    return true;
  }
  if(pathname==="/api/v1/admin/settings"&&method==="PUT"){
    if(admin.role!=="owner"){forbidden(res,json);return true;}
    const values={storeName:String(body.storeName||"").trim(),email:String(body.email||"").trim(),phone:String(body.phone||"").trim(),lowStockThreshold:Number(body.lowStockThreshold)};
    if(values.storeName.length<2||values.storeName.length>80||!Number.isInteger(values.lowStockThreshold)||values.lowStockThreshold<0||values.lowStockThreshold>1000){
      json(res,422,{error:{code:"INVALID_SETTINGS",message:"Проверьте название магазина и порог остатков"}});
      return true;
    }
    await transaction(pool,async(client)=>{
      for(const [key,value] of Object.entries(values)){
        await client.query("INSERT INTO store_settings(key,value) VALUES($1,$2::jsonb) ON CONFLICT(key) DO UPDATE SET value=EXCLUDED.value,updated_at=NOW()",
          [key,JSON.stringify(value)]);
      }
      await client.query("INSERT INTO audit_logs(actor_id,action,entity_type,entity_id) VALUES($1,'admin.settings.updated','store','settings')",[admin.id]);
    });
    json(res,200,{settings:values});
    return true;
  }

  json(res,404,{error:{code:"ADMIN_ROUTE_NOT_FOUND",message:"Раздел панели не найден"}});
  return true;
}
