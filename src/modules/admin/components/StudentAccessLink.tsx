"use client";

import { Button, useDocumentInfo, useField } from "@payloadcms/ui";
import type { TextFieldClientComponent } from "payload";
import React, { useState } from "react";

import { generateAccessToken, STUDENT_CABINET_PATH } from "../lib/accessToken";

/**
 * Поле accessToken в карточке ученика: показывает личную ссылку на кабинет,
 * позволяет скопировать её и перевыпустить (старая ссылка перестаёт работать после сохранения).
 */
export const StudentAccessLink: TextFieldClientComponent = ({ path }) => {
  const { id } = useDocumentInfo();
  const { value, setValue, initialValue } = useField<string>({ path });
  const [copied, setCopied] = useState(false);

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
    </div>
  );
};
