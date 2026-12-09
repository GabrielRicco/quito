# Quitô

**Dinheiro no controle. Contas em dia.**
Controle de ganhos e gastos com aviso de contas a vencer. Feito em HTML, CSS e JavaScript puro.

## Estrutura

```
index.html        landing page (celular 3D com Three.js, animações de scroll)
app/              o app em si
  index.html
  style.css
  app.js          telas e lógica
  db.js           login e dados no Supabase
  config.js       URL e chave pública do Supabase
  manifest.json
  icon.svg
supabase/
  schema.sql      tabelas e regras de segurança (rodar uma vez no SQL Editor)
```

Os botões "Criar conta" e "Entrar" da landing levam para `app/`.

## Publicar no GitHub Pages

1. Crie um repositório (ex.: `quito`).
2. Envie **tudo** desta pasta, mantendo a pasta `app/`.
3. **Settings → Pages → Deploy from a branch**, branch `main`, pasta `/ (root)`.
4. Em 1–2 minutos: `https://SEU-USUARIO.github.io/quito/` (landing) e `.../quito/app/` (app).

## Para editar

- **Seu nome no rodapé:** procure `[SEU NOME]` no `index.html`.
- **Cores:** variáveis no topo do `<style>` do `index.html` (`--lime` é o verde da marca) e no topo do `app/style.css`.
- **3D:** o script `type="module"` no fim do `index.html`. Se o 3D não carregar (navegador antigo, sem WebGL), aparece o logo no lugar.

## Supabase

1. **SQL Editor → New query**: cole `supabase/schema.sql` e clique em **Run**.
2. **Authentication → URL Configuration**:
   - Site URL: `https://SEU-USUARIO.github.io/quito/app/`
   - Redirect URLs: a mesma, mais `http://localhost:5500/app/` se testar no PC.
3. O envio de e-mails do Supabase grátis tem limite baixo por hora. Para poucos usuários serve.
   Se quiser pular a confirmação: **Authentication → Sign In / Providers → Email → Confirm email** (desligar).

Cada pessoa só vê os próprios dados: isso é garantido pelas regras (RLS) do banco, não pelo site.
