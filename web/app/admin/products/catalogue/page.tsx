"use client";

import Link from "next/link";
import { useState } from "react";
import { Download, FileSpreadsheet, Upload } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useQueryClient } from "@tanstack/react-query";
import {
  catalogueApi,
  catalogueError,
  CatalogueMode,
  CatalogueReport,
  CatalogueStatus,
  saveBlob,
} from "@/lib/catalogue";

export default function CataloguePage() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [mode, setMode] = useState<CatalogueMode>("catalogue");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<CatalogueReport | null>(null);
  const [report, setReport] = useState<CatalogueReport | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const displayed = report || preview;
  const statuses: CatalogueStatus[] = [
    "created",
    "updated",
    "skipped",
    "failed",
  ];
  const matches =
    displayed?.products.filter(
      (p) => filter === "all" || p.status === filter,
    ) || [];
  const reset = () => {
    setPreview(null);
    setReport(null);
    setConfirmed(false);
    setError("");
    setFilter("all");
    setPage(1);
  };
  const action = async (name: string, run: () => Promise<void>) => {
    setError("");
    setBusy(name);
    try {
      await run();
    } catch (e) {
      setError(await catalogueError(e));
    } finally {
      setBusy("");
    }
  };
  const download = (kind: "template" | "export", selectedMode: CatalogueMode) =>
    action(kind, () => catalogueApi.download(kind, selectedMode));
  const inspect = () =>
    action("preview", async () => {
      if (!file) return;
      reset();
      setPreview(await catalogueApi.preview(file, mode));
    });
  const apply = () =>
    action("import", async () => {
      if (!file || !preview?.token || !confirmed) return;
      const result = await catalogueApi.apply(file, mode, preview.token);
      setReport(result);
      setPreview(null);
      setConfirmed(false);
      setPage(1);
      // Reuse the existing query keys; mounted product/stock views refresh on return.
      await Promise.all(
        [
          "admin-products",
          "admin-stock",
          "products",
          "categories",
          "product",
          "hero-products",
        ].map((key) => qc.invalidateQueries({ queryKey: [key] })),
      );
    });

  return (
    <div className="admin-page">
      <section className="admin-panel p-5 sm:p-7">
        <Link
          href="/admin/products"
          className="text-sm underline underline-offset-4"
        >
          {t("admin.products")}
        </Link>
        <div className="mt-5 flex items-start gap-3">
          <FileSpreadsheet className="mt-1 h-7 w-7 shrink-0 text-[#1F4D33]" />
          <div>
            <h1 className="font-heading text-3xl sm:text-4xl">
              {t("catalogue.title")}
            </h1>
            <p className="admin-subcopy mt-3 max-w-3xl">
              {t("catalogue.intro")}
            </p>
          </div>
        </div>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            className="admin-btn-secondary"
            disabled={!!busy}
            onClick={() => download("template", "catalogue")}
          >
            <Download size={16} />
            {t("catalogue.fullTemplate")}
          </button>
          <button
            className="admin-btn-secondary"
            disabled={!!busy}
            onClick={() => download("template", "stock")}
          >
            <Download size={16} />
            {t("catalogue.stockTemplate")}
          </button>
          <button
            className="admin-btn-primary"
            disabled={!!busy}
            onClick={() => download("export", "catalogue")}
          >
            <Download size={16} />
            {t("catalogue.export")}
          </button>
          <button
            className="admin-btn-secondary"
            disabled={!!busy}
            onClick={() => download("export", "stock")}
          >
            <Download size={16} />
            {t("catalogue.exportStock")}
          </button>
        </div>
      </section>
      <section className="admin-panel space-y-5 p-5 sm:p-7" aria-busy={!!busy}>
        <h2 className="font-heading text-2xl">{t("catalogue.import")}</h2>
        <p className="admin-subcopy">{t("catalogue.rules")}</p>
        <div className="grid gap-5 md:grid-cols-2">
          <label className="space-y-2 text-sm">
            <span>{t("catalogue.mode")}</span>
            <select
              className="admin-input"
              value={mode}
              disabled={!!busy}
              onChange={(e) => {
                setMode(e.target.value as CatalogueMode);
                reset();
              }}
            >
              <option value="catalogue">{t("catalogue.fullMode")}</option>
              <option value="stock">{t("catalogue.stockMode")}</option>
            </select>
          </label>
          <label className="min-w-0 space-y-2 text-sm">
            <span>{t("catalogue.file")}</span>
            <input
              className="admin-input max-w-full"
              type="file"
              accept=".xlsx"
              disabled={!!busy}
              onChange={(e) => {
                reset();
                const next = e.target.files?.[0] || null;
                if (
                  next &&
                  (!/\.xlsx$/i.test(next.name) || next.size > 10 * 1024 * 1024)
                ) {
                  setFile(null);
                  setError(t("catalogue.fileError"));
                  return;
                }
                setFile(next);
              }}
            />
          </label>
        </div>
        {mode === "stock" && (
          <p className="rounded-xl bg-[#EFF5E7] p-4 text-sm text-[#1F4D33]">
            {t("catalogue.stockNotice")}
          </p>
        )}
        <button
          className="admin-btn-primary"
          disabled={!file || !!busy}
          onClick={inspect}
        >
          <Upload size={16} />
          {busy === "preview" ? t("catalogue.working") : t("catalogue.preview")}
        </button>
        {busy && (
          <p role="status" className="text-sm">
            {t("catalogue.working")}
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="break-words rounded-xl bg-red-50 p-4 text-sm text-red-800"
          >
            {error}
          </p>
        )}
      </section>
      {displayed && (
        <section
          className="admin-panel space-y-5 p-5 sm:p-7"
          aria-live="polite"
        >
          <h2 className="font-heading text-2xl">
            {report ? t("catalogue.report") : t("catalogue.previewTitle")}
          </h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {statuses.map((status) => (
              <div
                key={status}
                className="rounded-xl border border-[#E7DDCC] p-4"
              >
                <p className="text-sm">{t(`catalogue.${status}`)}</p>
                <p className="mt-2 text-2xl font-semibold">
                  {displayed.summary[status]}
                </p>
              </div>
            ))}
          </div>
          <p className="admin-subcopy">{t("catalogue.counting")}</p>
          {preview && (
            <div className="space-y-4 rounded-xl border border-[#D5DEC8] bg-[#F5F8EF] p-4">
              <p className="text-sm">
                {t("catalogue.previewNotice")}{" "}
                {preview.expiresAt &&
                  new Date(preview.expiresAt).toLocaleTimeString()}
              </p>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  className="mt-1 h-5 w-5 shrink-0"
                  checked={confirmed}
                  disabled={!!busy}
                  onChange={(e) => setConfirmed(e.target.checked)}
                />
                <span>{t("catalogue.confirmText")}</span>
              </label>
              <button
                className="admin-btn-primary"
                disabled={
                  !confirmed ||
                  !!busy ||
                  !(preview.summary.created + preview.summary.updated)
                }
                onClick={apply}
              >
                {t("catalogue.confirm")}
              </button>
            </div>
          )}
          {report && (
            <button
              className="admin-btn-secondary"
              onClick={() =>
                saveBlob(
                  new Blob([JSON.stringify(report, null, 2)], {
                    type: "application/json",
                  }),
                  "VIBIO_Import_Report.json",
                )
              }
            >
              <Download size={16} />
              {t("catalogue.downloadReport")}
            </button>
          )}
          <label className="block max-w-xs text-sm">
            {t("catalogue.filter")}
            <select
              className="admin-input mt-2"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="all">{t("catalogue.all")}</option>
              {statuses.map((s) => (
                <option value={s} key={s}>
                  {t(`catalogue.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <div className="overflow-x-auto">
            <table className="admin-table min-w-[640px]">
              <thead>
                <tr>
                  <th>{t("catalogue.lines")}</th>
                  <th>{t("admin.table.product")}</th>
                  <th>{t("catalogue.status")}</th>
                  <th>{t("catalogue.details")}</th>
                </tr>
              </thead>
              <tbody>
                {matches.slice((page - 1) * 25, page * 25).map((p, index) => (
                  <tr key={p.key || p.productId || index}>
                    <td>{p.rows.join(", ")}</td>
                    <td className="max-w-xs break-words">{p.name || "—"}</td>
                    <td>{t(`catalogue.${p.status}`)}</td>
                    <td className="max-w-xl">
                      {p.errors.map((message, i) => (
                        <p key={i} className="break-words text-sm text-red-800">
                          {message}
                        </p>
                      ))}
                      {p.warnings?.map((message, i) => (
                        <p
                          key={i}
                          className="break-words text-sm text-amber-800"
                        >
                          {message}
                        </p>
                      ))}
                      {p.changes && (
                        <details>
                          <summary className="cursor-pointer py-2 text-sm text-[#1F4D33]">
                            {t("catalogue.changes")}
                          </summary>
                          <div className="space-y-3 py-3 text-sm">
                            {p.changes.variants.map((v) => (
                              <p key={v.row}>
                                {v.after.sku || v.before?.sku || v.variantId} ·{" "}
                                {t("catalogue.lines")} {v.row}
                                <br />
                                {v.after.stock !== undefined && (
                                  <span>
                                    {t("catalogue.stock")}:{" "}
                                    {v.before?.stock ?? "—"} → {v.after.stock}{" "}
                                    ·{" "}
                                  </span>
                                )}
                                {v.after.price !== undefined && (
                                  <span>
                                    {t("catalogue.price")}:{" "}
                                    {v.before?.price ?? "—"} → {v.after.price}{" "}
                                    MAD
                                  </span>
                                )}
                              </p>
                            ))}
                            {p.changes.categories && (
                              <p>
                                {t("catalogue.categories")}:{" "}
                                {p.changes.categories
                                  .map((c) => c.name)
                                  .join(" > ")}
                              </p>
                            )}
                            {p.changes.tags && (
                              <p>
                                Tags:{" "}
                                {p.changes.tags
                                  .map((tag) => tag.name)
                                  .join(", ")}
                              </p>
                            )}
                            {Object.entries(p.changes.product).map(
                              ([field, value]) => (
                                <p key={field} className="break-words">
                                  <strong>
                                    {t(`catalogue.fields.${field}`, {
                                      defaultValue: field,
                                    })}
                                  </strong>
                                  :{" "}
                                  {Array.isArray(value)
                                    ? value.join(" | ")
                                    : String(value)}
                                </p>
                              ),
                            )}
                          </div>
                        </details>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {matches.length > 25 && (
            <div className="flex items-center justify-between gap-3">
              <button
                className="admin-btn-secondary"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                ←
              </button>
              <span>
                {page} / {Math.ceil(matches.length / 25)}
              </span>
              <button
                className="admin-btn-secondary"
                disabled={page * 25 >= matches.length}
                onClick={() => setPage((p) => p + 1)}
              >
                →
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
