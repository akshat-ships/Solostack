import type { Product } from "@/features/products/catalog";
import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";
import {
  BRAND_PRIMARY,
  BRAND_PRIMARY_DEEP,
  BRAND_ON_DARK,
  BRAND_CANVAS_DARK,
  DOCUMENT_ON_DARK,
} from "@/config/brand-colors";

export const size = { width: 1200, height: 630 };

export default function renderImage(product?: Product) {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "80px",
        backgroundColor: BRAND_CANVAS_DARK,
        backgroundImage: `radial-gradient(ellipse 80% 60% at 70% 0%, ${BRAND_PRIMARY}59, transparent 70%)`,
        color: DOCUMENT_ON_DARK,
        fontFamily: "sans-serif",
      }}
    >
      {/* Mark + wordmark */}
      <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            alignItems: "center",
            gap: "10px",
            width: "84px",
            height: "84px",
            borderRadius: "20px",
            background: `linear-gradient(135deg, ${BRAND_PRIMARY}, ${BRAND_PRIMARY_DEEP})`,
          }}
        >
          <div
            style={{
              width: "44px",
              height: "12px",
              borderRadius: "6px",
              backgroundColor: DOCUMENT_ON_DARK,
              marginRight: "8px",
            }}
          />
          <div
            style={{
              width: "44px",
              height: "12px",
              borderRadius: "6px",
              backgroundColor: DOCUMENT_ON_DARK,
              marginLeft: "8px",
            }}
          />
        </div>
        <div style={{ display: "flex", fontSize: "44px", fontWeight: 700, letterSpacing: "-1px" }}>
          {product ? "Stackivo  /  " + product.category : "Stackivo"}
        </div>
      </div>

      <div
        style={{
          display: "flex",
          marginTop: "56px",
          alignItems: "center",
          gap: "28px",
          fontSize: product ? "88px" : "76px",
          fontWeight: 700,
          letterSpacing: "-2.5px",
          lineHeight: 1.1,
          maxWidth: "950px",
        }}
      >
        {product && (
          <svg
            width="110"
            height="110"
            viewBox="0 0 32 32"
            fill="none"
            stroke={BRAND_ON_DARK}
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d={product.mark} />
          </svg>
        )}
        {product?.name ?? "Spend less time chasing payments."}
      </div>

      <div
        style={{
          display: "flex",
          marginTop: "32px",
          fontSize: "30px",
          color: DOCUMENT_ON_DARK,
          opacity: 0.78,
          maxWidth: product ? "1040px" : "900px",
          lineHeight: 1.45,
        }}
      >
        {product?.description ??
          "Track unpaid work, review follow-ups and record what lands in your bank with Collectant."}
      </div>

      <div
        style={{
          display: "flex",
          marginTop: "56px",
          fontSize: "24px",
          color: BRAND_ON_DARK,
          fontWeight: 600,
        }}
      >
        {new URL(siteConfig.url).host + (product ? "/products/" + product.slug : "")}
      </div>
    </div>,
    size,
  );
}
