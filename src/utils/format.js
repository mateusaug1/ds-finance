import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export function formatBRL(value, hidden = false) {
  if (hidden) return 'R$ •••••';
  const num = Number(value) || 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL'
  }).format(num);
}

export function formatDateBR(isoDate) {
  if (!isoDate) return '-';
  const parts = String(isoDate).slice(0, 10).split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatSimpleMarkdown(text) {
  const escaped = escapeHtml(text);
  return escaped
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/^\s*[-•]\s+(.+)$/gm, '<li>$1</li>')
    .replace(/(<li>.*<\/li>)/gs, '<ul>$1</ul>')
    .replace(/\n{2,}/g, '<br><br>')
    .replace(/\n/g, '<br>');
}

export function exportTransactionsCSV(transactions) {
  const headers = ['Data', 'Tipo', 'Categoria', 'Descrição', 'Forma de Pagamento', 'Recorrência', 'Valor (R$)'];
  const rows = transactions.map((t) => [
    formatDateBR(t.date),
    t.type === 'income' ? 'Receita' : 'Despesa',
    t.category || '',
    `"${String(t.description || '').replace(/"/g, '""')}"`,
    t.paymentMethod || '',
    t.recurrence || 'unica',
    Number(t.amount || 0).toFixed(2).replace('.', ',')
  ]);

  const csvContent = [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `ds-finance-transacoes-${new Date().toISOString().slice(0, 10)}.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export function exportTransactionsPDF(transactions, userName) {
  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text('DS Finance — Relatório Financeiro', 14, 18);
  doc.setFontSize(10);
  doc.text(`Titular: ${userName || 'Usuário'} | Gerado em: ${new Date().toLocaleDateString('pt-BR')}`, 14, 25);

  const rows = transactions.map((t) => [
    formatDateBR(t.date),
    t.type === 'income' ? 'Receita' : 'Despesa',
    t.category || '',
    t.description || '-',
    t.paymentMethod || '-',
    formatBRL(t.amount)
  ]);

  autoTable(doc, {
    startY: 32,
    head: [['Data', 'Tipo', 'Categoria', 'Descrição', 'Pagamento', 'Valor']],
    body: rows,
    styles: { fontSize: 9 },
    headStyles: { fillColor: [18, 20, 16], textColor: [183, 243, 107] }
  });

  doc.save(`ds-finance-relatorio-${new Date().toISOString().slice(0, 10)}.pdf`);
}
