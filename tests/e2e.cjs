// Teste de ponta a ponta: duas pessoas usando o app ao mesmo tempo (celulares simulados).
// Uso: node tests/e2e.cjs <pasta-de-screenshots>   (com supabase local + next rodando na porta 3000)
const { chromium, devices } = require('playwright');
const assert = require('assert');
const BASE = process.env.BASE ?? 'http://localhost:3000';
const OUT = process.argv[2] ?? '.';
const PW = 'SenhaForte!123';

async function signup(page, email) {
  await page.goto(BASE + '/login');
  await page.getByRole('button', { name: 'Primeiro acesso' }).click();
  await page.getByLabel('E-mail').fill(email);
  await page.getByLabel(/Crie uma senha/).fill(PW);
  await page.getByRole('button', { name: 'Criar minha conta' }).click();
  await page.getByRole('heading', { name: /Olá/ }).waitFor();
}

(async () => {
  const browser = await chromium.launch();
  const ctxC = await browser.newContext({ ...devices['Pixel 7'], locale: 'pt-BR' });
  const ctxI = await browser.newContext({ ...devices['iPhone 14'], locale: 'pt-BR', colorScheme: 'dark' });
  const camila = await ctxC.newPage();
  const italo = await ctxI.newPage();
  const errors = [];
  for (const p of [camila, italo]) p.on('pageerror', (e) => errors.push(e.message));

  // Não convidado não entra
  await camila.goto(BASE + '/login');
  await camila.getByRole('button', { name: 'Primeiro acesso' }).click();
  await camila.getByLabel('E-mail').fill('estranho@example.com');
  await camila.getByLabel(/Crie uma senha/).fill(PW);
  await camila.getByRole('button', { name: 'Criar minha conta' }).click();
  await camila.getByText('não tem permissão').waitFor();

  await signup(camila, 'camilaoliverb@outlook.com.br');
  await signup(italo, 'italoduartefranco@gmail.com');
  await camila.screenshot({ path: `${OUT}/01-inicio-vazio.png` });

  // Completar cartão Nubank: fecha 3, vence 10, limite 5.000
  await camila.getByRole('link', { name: 'Cartões', exact: true }).click();
  await camila.getByRole('link', { name: /Nubank/ }).click();
  {
    // Próximo fechamento (dia 3) e o vencimento dessa fatura (dia 10 do mesmo mês)
    const t = new Date();
    const add = t.getDate() >= 3 ? 1 : 0;
    const y = t.getFullYear() + Math.floor((t.getMonth() + add) / 12);
    const m = String(((t.getMonth() + add) % 12) + 1).padStart(2, '0');
    await camila.getByLabel('Próximo fechamento').fill(`${y}-${m}-03`);
    await camila.getByLabel('Vencimento dessa fatura').fill(`${y}-${m}-10`);
  }
  await camila.getByRole('button', { name: 'Camila' }).click();
  await camila.getByLabel('Limite total (opcional)').fill('5000');
  await camila.getByText(/Uma compra feita hoje cai na fatura/).waitFor();
  await camila.screenshot({ path: `${OUT}/02-editar-cartao.png`, fullPage: true });
  await camila.getByRole('button', { name: 'Salvar cartão' }).click();
  await camila.getByText('Fatura atual · fecha').first().waitFor();

  // Nova compra parcelada no Nubank: 600 em 3x
  await camila.goto(BASE + '/nova-compra');
  await camila.getByLabel('Valor total (R$)').fill('600');
  await camila.getByLabel('Onde comprou / o que foi').fill('Tênis das crianças');
  await camila.getByRole('button', { name: 'Nubank' }).click();
  await camila.getByRole('button', { name: 'Parcelado' }).click();
  await camila.getByRole('button', { name: 'Mais parcelas' }).click(); // 3
  await camila.getByRole('button', { name: 'Filhos' }).click();
  await camila.getByText('3x de R$ 200,00').waitFor();
  await camila.screenshot({ path: `${OUT}/03-nova-compra.png`, fullPage: true });
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));

  // Compra no Pix (já paga)
  await camila.goto(BASE + '/nova-compra');
  await camila.getByLabel('Valor total (R$)').fill('85,90');
  await camila.getByLabel('Onde comprou / o que foi').fill('Farmácia');
  await camila.getByRole('button', { name: 'Pix' }).click();
  await camila.getByRole('button', { name: 'Já paguei' }).click();
  await camila.getByRole('button', { name: 'Saúde' }).click();
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));

  // Contas fixas: Energia dia 16 (R$ 250), Babá dia 31 (R$ 1.200), Internet dia 12 (vencida)
  async function addFixed(name, value, day) {
    await camila.goto(BASE + '/contas');
    await camila.getByRole('button', { name: 'Nova conta fixa' }).click();
    await camila.getByLabel('Nome').fill(name);
    await camila.getByLabel('Valor previsto').fill(value);
    await camila.getByLabel('Dia venc.').fill(day);
    await camila.getByRole('button', { name: 'Salvar', exact: true }).click();
    await camila.getByRole('button', { name: new RegExp(name) }).first().waitFor();
  }
  await addFixed('Energia', '250', '16');
  await addFixed('Babá', '1200', '29');
  await addFixed('Internet', '120', '12');
  await camila.screenshot({ path: `${OUT}/04-contas.png`, fullPage: true });

  // Italo vê tudo na hora (tempo real), sem recarregar a página
  await italo.getByTestId('total-15').waitFor();
  await italo.waitForFunction(() => document.querySelector('[data-testid=total-15]')?.textContent?.includes('1.570,00'), null, { timeout: 15000 }).catch(async (e) => { await italo.screenshot({ path: OUT + '/debug-italo.png', fullPage: true }); console.log('ITALO:', await italo.textContent('main')); throw e; });
  await italo.screenshot({ path: `${OUT}/05-inicio-italo-escuro.png`, fullPage: true });

  // Italo marca a energia como paga com um toque; Camila vê
  await italo.getByRole('button', { name: 'Marcar Energia como paga' }).click();
  await italo.getByText('Energia marcada como paga').waitFor();
  await camila.goto(BASE + '/');
  await camila.waitForFunction(() => document.querySelector('[data-testid=total-15]')?.textContent?.includes('1.320,00'), null, { timeout: 15000 });
  await camila.screenshot({ path: `${OUT}/06-inicio-camila.png`, fullPage: true });

  // Cartão: fatura atual + futuras + limite
  await camila.goto(BASE + '/cartoes');
  await camila.getByRole('link', { name: /Nubank/ }).click();
  await camila.getByText('Próximas faturas').waitFor();
  await camila.screenshot({ path: `${OUT}/07-cartao.png`, fullPage: true });
  const body = await camila.textContent('body');
  assert.ok(body.includes('R$ 4.400,00'), 'limite disponível deveria ser 4.400');

  // Parcelamentos
  await camila.goto(BASE + '/parcelamentos');
  await camila.getByText('Parcela 1 de 3').waitFor();
  await camila.screenshot({ path: `${OUT}/08-parcelamentos.png`, fullPage: true });

  // Mercado: lista compartilhada
  await italo.goto(BASE + '/mercado');
  await italo.getByLabel('Novo item').fill('arroz, 2 feijão, café');
  await italo.getByRole('button', { name: 'Adicionar' }).click();
  await camila.goto(BASE + '/mercado');
  await camila.getByText('feijão').waitFor();
  assert.equal(await camila.getByLabel('Quantidade de feijão').inputValue(), '2');
  await camila.getByRole('button', { name: 'Pôr café no carrinho' }).click();
  await italo.getByRole('button', { name: 'Tirar café do carrinho' }).waitFor({ timeout: 15000 });
  // Quantidade e preço de cada item: total antes do caixa
  await camila.getByLabel('Preço de arroz').fill('25,90');
  await camila.getByLabel('Preço de arroz').press('Enter');
  await camila.getByLabel('Preço de feijão').fill('8,50');
  await camila.getByLabel('Preço de feijão').press('Enter');
  await camila.getByRole('button', { name: 'Mais arroz' }).click();
  await camila.getByRole('button', { name: 'Menos arroz' }).click();
  await camila.getByRole('button', { name: 'Pôr arroz no carrinho' }).click();
  await camila.getByRole('button', { name: 'Pôr feijão no carrinho' }).click();
  await camila.getByTestId('total-carrinho').filter({ hasText: '42,90' }).waitFor();
  await italo.getByTestId('total-carrinho').filter({ hasText: '42,90' }).waitFor({ timeout: 15000 });
  await camila.getByLabel('Onde está comprando').fill('Atacadão');
  await italo.screenshot({ path: `${OUT}/09-mercado.png`, fullPage: true });
  await camila.screenshot({ path: `${OUT}/09b-mercado-carrinho.png`, fullPage: true });
  await camila.getByRole('link', { name: /Finalizar compra de R\$ 42,90/ }).click();
  await camila.waitForURL(/nova-compra/);
  await camila.waitForFunction(() => [...document.querySelectorAll('input')].some((e) => e.value === 'Atacadão'), null, { timeout: 15000 });
  assert.equal(await camila.getByLabel('Onde comprou / o que foi').inputValue(), 'Atacadão');
  assert.equal(await camila.getByLabel('Valor total (R$)').inputValue(), '42,90');
  await camila.getByRole('button', { name: 'Pix' }).click();
  await camila.getByRole('button', { name: 'Já paguei' }).click();
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(BASE + '/mercado');
  await camila.getByText('Atacadão').waitFor();
  await camila.waitForTimeout(500);
  assert.equal(await camila.getByText('feijão').count(), 0, 'itens do carrinho saem da lista');

  // Pessoal
  await italo.goto(BASE + '/nova-compra?escopo=pessoal');
  await italo.getByLabel('Valor total (R$)').fill('59,90');
  await italo.getByLabel('Onde comprou / o que foi').fill('Corte de cabelo');
  await italo.getByRole('button', { name: 'Dinheiro' }).click();
  await italo.getByRole('button', { name: 'Já paguei' }).click();
  await italo.getByRole('button', { name: 'Salvar compra' }).click();
  await italo.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await italo.goto(BASE + '/pessoal');
  await italo.getByText('Corte de cabelo').waitFor();
  await italo.screenshot({ path: `${OUT}/10-pessoal.png`, fullPage: true });

  // Editar e apagar compra
  await camila.goto(BASE + '/compras');
  await camila.getByText('Farmácia').click();
  await camila.getByRole('heading', { name: 'Editar compra' }).waitFor();
  camila.once('dialog', (d) => d.accept());
  await camila.getByRole('button', { name: 'Excluir compra' }).click();
  await camila.waitForURL((u) => u.pathname === '/compras');
  assert.ok(!(await camila.textContent('body')).includes('Farmácia'));

  await camila.goto(BASE + '/configuracoes');
  await camila.screenshot({ path: `${OUT}/11-configuracoes.png`, fullPage: true });

  // Compras de meses anteriores, para a comparação
  for (const [desc, val, date, cat] of [['Mercado outubro', '780', '2026-10-15', 'Supermercado'], ['Mercado novembro', '920,50', '2026-11-10', 'Supermercado'], ['Cinema', '120', '2026-11-22', 'Lazer']]) {
    await camila.goto(BASE + '/nova-compra');
    await camila.getByLabel('Valor total (R$)').fill(val);
    await camila.getByLabel('Onde comprou / o que foi').fill(desc);
    await camila.getByLabel('Data da compra').fill(date);
    await camila.getByRole('button', { name: 'Pix' }).click();
  await camila.getByRole('button', { name: 'Já paguei' }).click();
    await camila.getByRole('button', { name: cat }).click();
    await camila.getByRole('button', { name: 'Salvar compra' }).click();
    await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  }

  // Relatórios
  await camila.goto(BASE + '/relatorios');
  await camila.getByText('Por categoria').waitFor();
  // abre com a cópia salva no celular e atualiza em seguida: espera o valor novo
  await camila.getByTestId('total-mes').filter({ hasText: 'R$ 1.672,80' }).waitFor({ timeout: 15000 }).catch(() => {});
  const totalMes = await camila.getByTestId('total-mes').textContent();
  assert.equal(totalMes, 'R$ 1.672,80', 'total de dezembro: ' + totalMes); // 250+1200+120 contas + 59,90 pessoal + 42,90 mercado
  await camila.screenshot({ path: `${OUT}/12-relatorios.png`, fullPage: true });
  const [download] = await Promise.all([camila.waitForEvent('download'), camila.getByRole('button', { name: /Baixar planilha/ }).click()]);
  assert.ok(download.suggestedFilename().endsWith('.xlsx'), 'planilha .xlsx: ' + download.suggestedFilename());
  await download.saveAs(OUT + '/relatorio.xlsx');
  const xlsx = require('fs').readFileSync(OUT + '/relatorio.xlsx');
  assert.equal(xlsx.subarray(0, 2).toString(), 'PK', 'arquivo Excel válido');
  await italo.goto(BASE + '/relatorios');
  await italo.getByText('Por categoria').waitFor();
  await italo.screenshot({ path: `${OUT}/13-relatorios-escuro.png`, fullPage: true });

  // Importar planilha
  await camila.goto(BASE + '/importar');
  await camila.locator('input[type=file]').setInputFiles(__dirname + '/fixtures/exemplo_planilha.xlsx');
  await camila.getByText('Quais meses importar?').waitFor();
  assert.ok(await camila.getByRole('checkbox').nth(0).isChecked()); // outubro
  assert.ok(!(await camila.getByRole('checkbox').nth(2).isChecked())); // dezembro (mês atual) desmarcado
  await camila.screenshot({ path: `${OUT}/14-importar.png`, fullPage: true });
  await camila.getByRole('button', { name: 'Importar 5 contas' }).click();
  await camila.getByText('Pronto! 5 contas importadas.').waitFor();
  // Importar de novo não duplica
  await camila.locator('input[type=file]').setInputFiles(__dirname + '/fixtures/exemplo_planilha.xlsx');
  await camila.getByText('5 já estão no app').waitFor();
  await camila.goto(BASE + '/relatorios');
  await camila.getByRole('button', { name: 'Mês anterior' }).click();
  await camila.getByRole('button', { name: 'Mês anterior' }).click();
  await camila.getByTestId('total-mes').filter({ hasText: 'R$ 2.141,40' }).waitFor(); // outubro: 1.361,40 + 780 mercado

  // Pix para pagar depois: fica a pagar no Início, no mês do vencimento
  const brNum = (t) => Number(t.replace(/[^\d,]/g, '').replace(',', '.'));
  const pendenteDaqui2 = async () => {
    await camila.goto(BASE + '/');
    await camila.getByRole('button', { name: 'Próximo mês' }).click();
    await camila.getByRole('button', { name: 'Próximo mês' }).click();
    await camila.getByText('Voltar para o mês atual').waitFor();
    await camila.waitForTimeout(1500);
    return brNum(await camila.locator('.stat').filter({ hasText: 'Pendente' }).locator('.value').innerText());
  };
  const antes = await pendenteDaqui2();
  await camila.goto(BASE + '/nova-compra');
  await camila.getByLabel('Valor total (R$)').fill('300');
  await camila.getByLabel('Onde comprou / o que foi').fill('Dentista');
  await camila.getByRole('button', { name: 'Pix' }).click();
  {
    const t = new Date(); t.setMonth(t.getMonth() + 2, 10);
    const venc = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-10`;
    await camila.getByLabel('Vencimento').fill(venc);
  }
  await camila.getByText(/Fica a pagar em/).waitFor();
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  const depois = await pendenteDaqui2();
  assert.equal(Math.round((depois - antes) * 100), 30000, `Pendente daqui a 2 meses: antes ${antes}, depois ${depois}`);

  // Compra com cartão novo criado na hora, com as datas de fechamento e vencimento
  await camila.goto(BASE + '/nova-compra');
  await camila.getByLabel('Valor total (R$)').fill('100');
  await camila.getByLabel('Onde comprou / o que foi').fill('Loja nova');
  await camila.getByRole('button', { name: '+ Outro cartão' }).click();
  await camila.getByLabel('Nome do cartão').fill('Cartão Teste');
  await camila.getByLabel('Fecha em').fill('2027-01-07');
  await camila.getByLabel('Vence em').fill('2027-02-15');
  await camila.getByText(/Vai para a fatura que vence em/).waitFor();
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(BASE + '/cartoes');
  await camila.getByText('Cartão Teste').waitFor();

  // Editar a compra: trocar a fatura e conferir que a escolha não se perde ao editar de novo
  await camila.getByText('Cartão Teste').click();
  await camila.getByText('Loja nova').first().click();
  await camila.waitForURL(/nova-compra\?id=/);
  const editUrl = camila.url();
  await camila.getByRole('button', { name: /Vence 15\/02\/2027 \(automática\)/ }).waitFor();
  await camila.getByRole('button', { name: 'Vence 15/03/2027' }).click();
  await camila.getByText(/Vai para a fatura que vence em/).filter({ hasText: '15/03/2027' }).waitFor();
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(editUrl);
  await camila.getByRole('button', { name: 'Vence 15/03/2027', pressed: true }).waitFor();
  await camila.getByLabel('Onde comprou / o que foi').fill('Loja nova 2');
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(editUrl);
  await camila.getByLabel('Onde comprou / o que foi').fill('Loja nova 2');
  await camila.getByRole('button', { name: 'Vence 15/03/2027', pressed: true }).waitFor();
  await camila.getByText(/Vai para a fatura que vence em/).filter({ hasText: '15/03/2027' }).waitFor();

  // Ajustar valor e vencimento de cada parcela
  await camila.goto(editUrl);
  await camila.getByRole('button', { name: 'Parcelado' }).click();
  await camila.getByRole('button', { name: 'Mudar valor ou vencimento de cada parcela' }).click();
  await camila.getByLabel('Parcela 1 (R$)').fill('70');
  await camila.getByLabel('Parcela 2 (R$)').fill('20');
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.getByText(/A soma das parcelas .* está diferente/).waitFor();
  await camila.getByLabel('Parcela 2 (R$)').fill('30');
  await camila.getByLabel('Fatura da parcela 2').selectOption('2027-05-15');
  await camila.getByRole('button', { name: 'Salvar compra' }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(editUrl);
  await camila.getByLabel('Fatura da parcela 2').waitFor();
  assert.equal(await camila.getByLabel('Fatura da parcela 2').inputValue(), '2027-05-15');
  assert.equal(await camila.getByLabel('Parcela 1 (R$)').inputValue(), '70,00');
  assert.equal(await camila.getByLabel('Parcela 2 (R$)').inputValue(), '30,00');

  // Excluir a compra pelo botão do topo e depois o cartão
  camila.once('dialog', (d) => d.accept());
  await camila.getByRole('button', { name: 'Excluir', exact: true }).click();
  await camila.waitForURL((u) => !u.pathname.includes('nova-compra'));
  await camila.goto(BASE + '/cartoes');
  await camila.getByText('Cartão Teste').click();
  await camila.getByRole('link', { name: 'Editar' }).click();
  camila.once('dialog', (d) => d.accept());
  await camila.getByRole('button', { name: 'Excluir', exact: true }).click();
  await camila.waitForURL((u) => u.pathname.endsWith('/cartoes'));
  await camila.waitForTimeout(1000);
  assert.equal(await camila.getByText('Cartão Teste').count(), 0, 'cartão excluído ainda aparece');

  assert.deepEqual(errors, [], 'erros de JavaScript na página: ' + errors.join('\n'));
  console.log('E2E OK');
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
