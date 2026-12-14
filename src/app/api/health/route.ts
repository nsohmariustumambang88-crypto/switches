import { connection } from "next/server";
import { hasDatabase } from "@/lib/db";
import { accountsConfigured } from "@/lib/auth";
import { ownerConfigured } from "@/lib/owner-auth";
import { hasCloudinary } from "@/lib/cloudinary";
import { getCatalog } from "@/lib/data/catalog";
import { paymentsConfigured } from "@/lib/nowpayments";

/** GET /api/health — which backends are connected (booleans only; no hosts, keys or folders). */
export async function GET() {
  await connection();
  const catalog = await getCatalog();
  return Response.json({
    ok: true,
    database: { configured: hasDatabase, accounts: accountsConfigured() },
    ownerLogin: ownerConfigured(),
    cloudinary: { configured: hasCloudinary },
    payments: { nowpayments: paymentsConfigured() },
    catalog: { source: catalog.source, products: catalog.products.length },
  });
}
