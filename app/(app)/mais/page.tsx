'use client';

import Link from 'next/link';
import { PageHead } from '@/components/ui';
import { Icon } from '@/components/Icon';

const ITEMS = [
  { href: '/contas', icon: 'repeat', title: 'Contas fixas e do mês', text: 'Energia, água, escola, babá…' },
  { href: '/parcelamentos', icon: 'layers', title: 'Parcelamentos', text: 'Parcela 3 de 10, quanto falta' },
  { href: '/compras', icon: 'list', title: 'Todas as compras', text: 'Histórico, editar e apagar' },
  { href: '/relatorios', icon: 'chart', title: 'Relatórios', text: 'Gráficos, comparação, planilha' },
  { href: '/configuracoes', icon: 'gear', title: 'Configurações', text: 'Categorias, membros, tema' },
];

export default function Mais() {
  return (
    <main className="page">
      <PageHead title="Mais" />
      <div className="list">
        {ITEMS.map((i) => (
          <Link key={i.href} href={i.href} className="list-item">
            <span style={{ color: 'var(--primary)' }}><Icon name={i.icon} size={28} /></span>
            <div className="grow">
              <div style={{ fontWeight: 800 }}>{i.title}</div>
              <div className="small muted">{i.text}</div>
            </div>
            <Icon name="chevron" />
          </Link>
        ))}
      </div>
    </main>
  );
}
