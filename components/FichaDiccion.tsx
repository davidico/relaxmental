"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import { useData } from "@/lib/data";
import { marcarHabito } from "@/lib/habits";
import { diccionDe } from "@/lib/diccion";
import type { Habito } from "@/lib/types";

/** La ficha de dicción del día (se abre al tocar el ícono del momento que cuenta para el hábito de dicción) */
export default function FichaDiccion({ dia, habito, onClose }: { dia: string; habito: Habito; onClose: () => void }) {
  const { save } = useData();
  const d = diccionDe(dia);
  const hecho = !!habito.hechos[dia];
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [onClose]);
  return createPortal(
    <div className="modal hd-modal" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="sheet hf hd-hoja hy-dic" role="dialog" aria-modal="true" aria-labelledby="dic-h">
        <h2 id="dic-h" className="hd-hoja-h">{habito.name} · día {d.dia} de 30</h2>
        <p><strong>Trabalenguas ({d.sonido}):</strong> {d.trabalenguas}</p>
        <p><strong>Palabra del día:</strong> en vez de «{d.palabra}», di: {d.alternativas}.</p>
        <p><strong>Consejo:</strong> {d.consejo}</p>
        <p><strong>Reto:</strong> usa una de esas palabras en una conversación de verdad y lee en voz alta, despacio, de 3 a 6 versículos.</p>
        <div className="hd-hoja-pie">
          {habito.enlace && <a className="btn ghost" href={habito.enlace} target="_blank" rel="noopener noreferrer">Abrir la lectura</a>}
          <button type="button" className="btn ghost" onClick={onClose}>Cerrar</button>
          <button type="button" className="btn" aria-pressed={hecho} onClick={() => { save("habitos", marcarHabito(habito, dia, !hecho)); onClose(); }}>{hecho ? "✓ Hecho" : "Marcar hecho"}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
