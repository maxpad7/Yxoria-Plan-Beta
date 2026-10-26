export const PDF_PRINT_FOOTER_CSS = `
  .pdf-print-footer {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 9px;
    color: #94a3b8;
    padding: 6px 0;
    border-top: 1px solid #e2e8f0;
    background: #fff;
  }
  .pdf-print-footer .pf-left { font-weight: 600; color: #475569; }
  .pdf-print-footer .pf-center { color: #64748b; }
  .pdf-print-footer .pf-right { }
`;

export function pdfPrintFooterHtml(): string {
  const date = new Date().toLocaleDateString('fr-FR');
  return `<div class="pdf-print-footer"><span class="pf-left">maxpad.ch</span><span class="pf-center">Yxoria Plan</span><span class="pf-right">Exporté le ${date}</span></div>`;
}

export const PDF_PAGE_MARGIN_BOTTOM = '@page { margin: 14mm; margin-bottom: 20mm; }';
