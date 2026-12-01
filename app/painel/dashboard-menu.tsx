'use client';

import {
  BarChart3,
  CalendarDays,
  Archive,
  Wallet,
  BellRing,
  Database,
  FileBarChart,
  FlaskConical,
  LogOut,
  Menu,
  ReceiptText,
} from 'lucide-react';
import type { LinkDomain } from '@/db';
import { BackgroundRefresh } from './background-refresh';
import { DomainManager } from './domain-manager';
import { InstallationGuide } from './installation-guide';
import { PushNotifications } from './push-notifications';
import { DismissableDetails } from './dismissable-details';
import { ThemeToggle } from './theme-toggle';

export function DashboardMenu({
  initialDomains,
  period,
}: {
  initialDomains: LinkDomain[];
  period: string;
}) {
  return (
    <DismissableDetails className="dashboard-menu">
      <summary>
        <Menu /> <span>Menu</span>
      </summary>
      <div className="dashboard-menu-panel">
        <a className="topbar-link" href={`/painel?period=${period}`}>
          <BarChart3 /> <span>Painel</span>
        </a>
        <a className="topbar-link" href={`/painel/avisos?period=${period}`}>
          <BellRing /> <span>Avisos</span>
        </a>
        <a className="topbar-link" href={`/painel/dados?period=${period}`}>
          <Database /> <span>Dados</span>
        </a>
        <a className="topbar-link" href="/painel/relatorio?period=30d">
          <FileBarChart /> <span>Relatório</span>
        </a>
        <a className="topbar-link" href="/painel/vendas">
          <ReceiptText /> <span>Histórico</span>
        </a>
        <a className="topbar-link" href="/painel/operacao">
          <CalendarDays />
          <span>Operação</span>
        </a>
        <a className="topbar-link" href="/painel/estoque">
          <Archive />
          <span>Estoque de páginas</span>
        </a>
        <a className="topbar-link" href="/painel/financeiro">
          <Wallet />
          <span>Financeiro</span>
        </a>
        <a className="topbar-link" href="/painel/teste-checkout">
          <FlaskConical /> <span>Teste de Checkout</span>
        </a>
        <a className="topbar-link" href="/painel/operacao?aba=verification">
          <Archive /> <span>Verificação</span>
        </a>
        <a className="topbar-link" href="/painel/operacao?aba=messenger">
          <Archive /> <span>Messenger Bloqueado</span>
        </a>
        <a className="topbar-link" href="/painel/operacao?aba=zero-views">
          <Archive /> <span>Views zerada</span>
        </a>
        <a className="topbar-link" href="/painel/arquivados">
          <Archive /> <span>Arquivados</span>
        </a>
        <BackgroundRefresh />
        <PushNotifications />
        <DomainManager initialDomains={initialDomains} />
        <InstallationGuide />
        <ThemeToggle />
        <form action="/api/sair" method="post">
          <button className="logout-button" type="submit">
            <LogOut /> Sair
          </button>
        </form>
      </div>
    </DismissableDetails>
  );
}
