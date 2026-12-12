import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  compress: true,
  // `next dev` and `next start` must never share `.next`: the dev compiler
  // rewrites the build output and silently removes the production server-action
  // manifest, which makes every admin form (payments, settings, etc.) no-op.
  distDir: process.env.NODE_ENV === "development" ? ".next-dev" : ".next",
  async redirects() {
    return [
      {
        // Send the old *.vercel.app production host to the custom domain.
        source: "/:path*",
        has: [{ type: "host", value: "snscollection.vercel.app" }],
        destination: "https://snscollection.com.bd/:path*",
        statusCode: 301,
      },
    ];
  },
  // Mongoose/libmongodb, Cloudinary and PDFKit ship Node-only code (native
  // bindings / dynamic requires), so keep them outside the server bundle.
  serverExternalPackages: ["mongoose", "mongodb", "cloudinary", "pdfkit"],
  // The receipt route reads these at runtime. Without this, Vercel's file
  // tracing can leave them out of the serverless bundle.
  outputFileTracingIncludes: {
    "/api/orders/**": [
      "./assets/fonts/**",
      "./public/logo.jpeg",
      // PDFKit resolves its built-in fonts through dynamic subpath imports
      // (`#standard-fonts/*`), which nft does not trace automatically. Without
      // these the receipt route fails on Vercel when it constructs a document.
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/pdfkit/js/data/**",
    ],
    "/api/admin/orders/**": [
      "./assets/fonts/**",
      "./public/logo.jpeg",
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/pdfkit/js/data/**",
    ],
    "/api/admin/receipts/**": [
      "./assets/fonts/**",
      "./public/logo.jpeg",
      "./node_modules/pdfkit/js/standard-fonts/**",
      "./node_modules/pdfkit/js/data/**",
    ],
  },
};

export default nextConfig;
