"use client";

import { Button, useDocumentInfo, useField } from "@payloadcms/ui";
import type { TextFieldClientComponent } from "payload";
import { QRCodeSVG } from "qrcode.react";
import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { generateAccessToken, STUDENT_CABINET_PATH } from "../lib/accessToken";

/**
 * Поле accessToken в карточке ученика: показывает личную ссылку на кабинет,
 * позволяет скопировать её и перевыпустить (старая ссылка перестаёт работать после сохранения).
 */
export const StudentAccessLink: TextFieldClientComponent = ({ path }) => {
  const { id, title } = useDocumentInfo();
  const { value, setValue, initialValue } = useField<string>({ path });
  const [copied, setCopied] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const link = value ? `${origin}${STUDENT_CABINET_PATH}/${value}` : "";
  const isUnsaved = Boolean(value) && value !== initialValue;

  const copy = async () => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      window.prompt("Скопируйте ссылку:", link);
    }
  };

  const regenerate = () => {
    if (
      value &&
      !window.confirm(
        "Старая ссылка перестанет работать после сохранения. Перевыпустить?",
      )
    ) {
      return;
    }
    setValue(generateAccessToken());
  };

  return (
    <div className="field-type" style={{ marginBottom: 24 }}>
      <label className="field-label">Ссылка для ученика</label>

      {!id && !value ? (
        <p style={{ color: "var(--theme-elevation-500)", margin: 0 }}>
          Появится после сохранения ученика.
        </p>
      ) : (
        <>
          {link && (
            <div
              style={{
                wordBreak: "break-all",
                fontSize: 12,
                padding: "8px 10px",
                background: "var(--theme-elevation-50)",
                borderRadius: 4,
                marginBottom: 8,
              }}
            >
              {link}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {link && !isUnsaved && (
              <Button buttonStyle="primary" size="small" margin={false} onClick={copy}>
                {copied ? "Скопировано ✓" : "Скопировать"}
              </Button>
            )}
            {link && !isUnsaved && (
              <Button
                buttonStyle="secondary"
                size="small"
                margin={false}
                onClick={() => setQrOpen(true)}
              >
                Показать QR
              </Button>
            )}
            <Button buttonStyle="secondary" size="small" margin={false} onClick={regenerate}>
              {value ? "Перевыпустить" : "Создать ссылку"}
            </Button>
          </div>
          {isUnsaved && (
            <p style={{ color: "var(--theme-warning-500, #b26a00)", fontSize: 12, marginTop: 8 }}>
              Нажмите «Сохранить», чтобы ссылка заработала.
            </p>
          )}
        </>
      )}
      {qrOpen && link && (
        <QrModal link={link} title={title} onClose={() => setQrOpen(false)} />
      )}
    </div>
  );
};

/** Окно с QR-кодом личной ссылки: ученик сканирует его телефоном. */
const QrModal = ({
  link,
  title,
  onClose,
}: {
  link: string;
  title?: string;
  onClose: () => void;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const download = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${(title || "ученик").trim().replace(/\s+/g, "-")}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR-код ссылки ученика"
      onClick={onClose}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 1000,
        background: "rgba(0, 0, 0, 0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          background: "var(--theme-elevation-0)",
          color: "var(--theme-text)",
          borderRadius: 8,
          padding: 24,
          width: "min(400px, 100%)",
          textAlign: "center",
          boxShadow: "0 10px 40px rgba(0, 0, 0, 0.3)",
        }}
      >
        {title && <h3 style={{ margin: "0 0 4px" }}>{title}</h3>}
        <p style={{ margin: "0 0 16px", color: "var(--theme-elevation-500)", fontSize: 13 }}>
          Отсканируйте камерой телефона, чтобы открыть кабинет
        </p>
        <div
          style={{
            background: "#fff",
            padding: 16,
            borderRadius: 8,
            display: "inline-block",
            lineHeight: 0,
          }}
        >
          <QRCodeSVG
            ref={svgRef}
            value={link}
            size={280}
            level="M"
            marginSize={2}
            bgColor="#ffffff"
            fgColor="#000000"
            style={{ width: "min(280px, 70vw)", height: "auto" }}
          />
        </div>
        <div
          style={{
            wordBreak: "break-all",
            fontSize: 11,
            color: "var(--theme-elevation-500)",
            margin: "12px 0 16px",
          }}
        >
          {link}
        </div>
        <div style={{ display: "flex", gap: 8, justifyContent: "center", flexWrap: "wrap" }}>
          <Button buttonStyle="secondary" size="small" margin={false} onClick={download}>
            Скачать
          </Button>
          <Button buttonStyle="primary" size="small" margin={false} onClick={onClose}>
            Закрыть
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
