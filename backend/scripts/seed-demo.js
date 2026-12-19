import pg from "pg";
import { products, categories } from "../../frontend/src/data/products.js";
import { loadConfig } from "../src/config.js";

const config = loadConfig();
if (!config.databaseUrl) throw new Error("DATABASE_URL не задан");
const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 1 });

try {
  const categoryIds = new Map();
  const uniqueCategories = new Map(categories.map((item) => [item.filter, item]));
  for (const [slug, category] of uniqueCategories) {
    const result = await pool.query(
      `INSERT INTO categories (slug,name,sort_order,is_active)
       VALUES ($1,$2,$3,TRUE)
       ON CONFLICT (slug) DO UPDATE SET name=EXCLUDED.name, updated_at=NOW()
       RETURNING id`,
      [slug, category.title, [...uniqueCategories.keys()].indexOf(slug)]
    );
    categoryIds.set(slug, result.rows[0].id);
  }

  for (const product of products) {
    const categoryId = categoryIds.get(product.category) || null;
    const metadata = {
      color: product.color || "",
      material: product.material || "",
      subcategory: product.subcategory || "",
      categoryLabel: product.categoryLabel || "",
      imageAlt: product.imageAlt || "",
      externalId: product.id,
      oldPrice: product.oldPrice || null
    };
    const result = await pool.query(
      `INSERT INTO products (category_id,sku,title,brand,description,price_kopecks,old_price_kopecks,currency,image_url,metadata,is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,'RUB',$8,$9::jsonb,TRUE)
       ON CONFLICT (sku) DO UPDATE SET category_id=EXCLUDED.category_id,title=EXCLUDED.title,brand=EXCLUDED.brand,
         description=EXCLUDED.description,price_kopecks=EXCLUDED.price_kopecks,old_price_kopecks=EXCLUDED.old_price_kopecks,
         image_url=EXCLUDED.image_url,metadata=EXCLUDED.metadata,is_active=TRUE,updated_at=NOW()
       RETURNING id`,
      [categoryId,product.sku,product.title,product.brand || "",product.description || "",
       Math.round(Number(product.price) * 100),
       product.oldPrice ? Math.round(Number(product.oldPrice) * 100) : null,
       product.image || null,JSON.stringify(metadata)]
    );
    const productId = result.rows[0].id;
    for (const variant of product.variants || []) {
      const variantSku = `${product.sku}-${variant.id}`;
      await pool.query(
        `INSERT INTO product_variants (product_id,sku,label,attributes,stock_quantity,reserved_quantity,allow_backorder,is_active)
         VALUES ($1,$2,$3,$4::jsonb,$5,0,FALSE,TRUE)
         ON CONFLICT (sku) DO UPDATE SET product_id=EXCLUDED.product_id,label=EXCLUDED.label,
           attributes=EXCLUDED.attributes,stock_quantity=EXCLUDED.stock_quantity,is_active=TRUE,updated_at=NOW()`,
        [productId,variantSku,variant.label,JSON.stringify({ externalId: variant.id }),Math.max(0,Number(variant.stock)||0)]
      );
    }
  }
  const count = await pool.query("SELECT COUNT(*)::int AS products FROM products WHERE is_active=TRUE");
  console.log(`Demo catalog seeded: ${count.rows[0].products} products`);
} finally {
  await pool.end();
}
