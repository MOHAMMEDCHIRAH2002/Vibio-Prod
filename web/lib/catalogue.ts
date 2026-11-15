import { api } from "./api";

export type CatalogueMode = "catalogue" | "stock";
export type CatalogueStatus = "created" | "updated" | "skipped" | "failed";
export interface CatalogueResult {
  name: string;
  rows: number[];
  productId?: string;
  key?: string;
  status: CatalogueStatus;
  errors: string[];
  warnings?: string[];
  changes?: {
    product: Record<string, unknown>;
    variants: {
      row: number;
      variantId?: string;
      before: { sku?: string; stock: number; price: string | number } | null;
      after: { sku?: string; stock?: number; price?: number };
    }[];
    categories?: { name: string; id?: string }[];
    tags?: { name: string }[];
  };
}
export interface CatalogueReport {
  summary: Record<CatalogueStatus, number>;
  products: CatalogueResult[];
  token?: string;
  expiresAt?: string;
}
export const catalogueApi = {
  preview: (file: File, mode: CatalogueMode) => upload("preview", file, mode),
  apply: (file: File, mode: CatalogueMode, token: string) =>
    upload("import", file, mode, token),
  download: async (kind: "template" | "export", mode: CatalogueMode) => {
    const blob = await api.get<Blob, Blob>(`/admin/catalogue/${kind}`, {
      params: { mode },
      responseType: "blob",
      timeout: 120000,
    });
    saveBlob(
      blob,
      kind === "template"
        ? mode === "stock"
          ? "VIBIO_Stock_Update_Template.xlsx"
          : "VIBIO_Catalogue_Template.xlsx"
        : mode === "stock"
          ? "VIBIO_Stock.xlsx"
          : "VIBIO_Catalogue.xlsx",
    );
  },
};
function upload(
  endpoint: string,
  file: File,
  mode: CatalogueMode,
  token?: string,
) {
  const data = new FormData();
  data.append("file", file);
  data.append("mode", mode);
  if (token) data.append("token", token);
  return api.post<CatalogueReport, CatalogueReport>(
    `/admin/catalogue/${endpoint}`,
    data,
    { headers: { "Content-Type": "multipart/form-data" }, timeout: 300000 },
  );
}
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob),
    anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export async function catalogueError(error: any): Promise<string> {
  let data = error?.response?.data;
  if (data instanceof Blob) {
    try {
      data = JSON.parse(await data.text());
    } catch {
      /* use fallback */
    }
  }
  return Array.isArray(data?.message)
    ? data.message.join(" · ")
    : data?.message || error?.message || "Erreur";
}
