# ClickAtlas — versão Hostinger

Painel do funil BuyGoods feito para rodar como aplicação **Next.js + MySQL** na
Hostinger:

`Bridge Page → VSL → Checkout → Venda`

Cada etapa é separada corretamente:

- `bridge_view`: abriu a Bridge Page;
- `bridge_to_vsl`: passou da Bridge para a VSL;
- `vsl_view`: a VSL carregou;
- `vsl_to_checkout`: passou da VSL para a oferta;
- `checkout`: o checkout real da BuyGoods chamou o pixel;
- venda: o postback da BuyGoods confirmou o pedido.

Um clique em botão nunca é registrado como checkout.

## Publicação na Hostinger

O ZIP precisa ter o `package.json` na raiz e não deve conter `node_modules`.
Na implantação, use:

- Framework: **Next.js**;
- Node.js: **22.x**;
- Instalação: `npm install`;
- Build: `npm run build`;
- Inicialização: `npm start`.

Crie um banco MySQL no hPanel. O próprio sistema cria as tabelas na primeira
conexão; não é necessário importar o arquivo SQL manualmente.

Cadastre estas variáveis privadas na tela de implantação:

```text
ADMIN_SECRET=senha-do-painel
BUYGOODS_POSTBACK_SECRET=segredo-do-postback
TELEGRAM_BOT_TOKEN=token-do-bot
TELEGRAM_CHAT_ID=id-do-chat
NEXT_PUBLIC_SITE_URL=https://seu-dominio.com
DB_HOST=localhost
DB_PORT=3306
DB_NAME=nome-completo-do-banco
DB_USER=usuario-completo-do-banco
DB_PASSWORD=senha-do-banco
DB_SSL=false
```

Não coloque senhas diretamente no código nem dentro do ZIP.

## Cadastro de perfil

No painel, cadastre:

1. nome e `subid` do perfil;
2. URL editável da Bridge Page;
3. URL da VSL;
4. URL de afiliado da BuyGoods;
5. nome da oferta.

O link divulgado será `https://SEU_DOMINIO/t/nome-do-perfil`. Ele acrescenta
automaticamente:

```text
?subid=nome-do-perfil&subid2=ID_UNICO_DO_CLIQUE
```

Se a URL já tiver parâmetros, o sistema usa `&` e substitui valores antigos de
`subid` e `subid2`.

## Bridge Page

Cole antes de `</body>` e marque o link que abre a VSL:

```html
<script src="https://SEU_DOMINIO/tracker.js" data-stage="bridge" defer></script>
<a href="#" data-clickatlas="vsl">Assistir à apresentação</a>
```

## VSL

Cole antes de `</body>` e marque o botão que leva à BuyGoods:

```html
<script src="https://SEU_DOMINIO/tracker.js" data-stage="vsl" defer></script>
<a href="#" data-clickatlas="checkout">Comprar agora</a>
```

Esse clique registra somente `vsl_to_checkout`.

## Pixel de checkout da BuyGoods

Em **Funnel Pixels**, cadastre na etapa **Checkout**:

```html
<script>
  document.addEventListener('DOMContentLoaded', function () {
    new Image().src =
      'https://SEU_DOMINIO/api/buygoods/checkout?subid={SUBID}&subid2={SUBID2}';
  });
</script>
```

Somente essa chamada cria `checkout` e dispara a notificação no Telegram.

## Postback de venda da BuyGoods

Use o mesmo valor de `BUYGOODS_POSTBACK_SECRET` em `SEU_SEGREDO`:

```text
https://SEU_DOMINIO/api/buygoods/sale?secret=SEU_SEGREDO&subid={SUBID}&subid2={SUBID2}&order_id={ORDERID}&commission={COMMISSION_AMOUNT}&conversion={CONV_TYPE}&upsell={FLAG_UPSELL}&parent={UPSELL_PARENT}
```

O par `ORDERID + CONV_TYPE` é único. Repetições do mesmo postback não duplicam
a venda nem a mensagem no Telegram.

## Desenvolvimento local

```bash
npm install
npm run build
npm start
```

O esquema de referência também está em `database/schema.mysql.sql`.
