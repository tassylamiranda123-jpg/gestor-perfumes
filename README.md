# Clube da Perfumaria — PWA de Gestão para Loja de Perfumes

Aplicativo Web Progressivo (**PWA**) 100% focado em celular (*mobile-first*), leve, rápido e com funcionamento **offline**, criado para controlar estoque mensal, vendas diretas, rifas digitais, lucros líquidos e backup completo da sua loja de perfumes.

---

## Principais Funcionalidades

### 1. Aba "Estoque & Vendas" (organizada por meses)
- **Seletor de Mês/Ano no topo** (navegação por setas `<` `>` ou calendário mensal com indicador visual nos meses que já têm lançamentos).
- **Resumo automático do mês**:
  - **Lucro Líquido do Mês** (lucro realizado dos perfumes vendidos + margem média e lucro potencial do estoque parado).
  - **Total Investido (Atacado)** de todos os perfumes registrados no mês.
  - **Total Faturado (Venda)** de todos os perfumes vendidos no mês.
- **Cadastro rápido de perfumes** com: Nome do perfume, Marca/ML, Data de entrada, Valor de atacado (custo), Valor de venda e Status (`Em estoque` / `Vendido`), com **prévia de lucro e margem em tempo real** enquanto você digita.
- **Cálculo automático por item**:
  - `Lucro = Valor de Venda − Valor de Atacado`
  - `Margem (%) = (Lucro ÷ Valor de Venda) × 100`
- **Ações com 1 toque**: botão direto no card para **Marcar vendido** (ou voltar para estoque), além de **Editar**, **Excluir** e botão **Desfazer** caso toque por engano.
- **Busca e filtros rápidos**: filtre por `Todos`, `Em estoque` ou `Vendidos` e pesquise por nome ou marca.

### 2. Aba "Rifas Digitais"
- **Resumo mensal no topo**: Total de rifas no mês, Total gasto com frete, Total arrecadado, Custo total dos perfumes e **Lucro Líquido Real das Rifas**.
- **Cadastro de rifas** com: Nome do perfume, Data do sorteio/saída, Valor de custo (atacado), Valor arrecadado na rifa, Valor do frete e Ganhador/Observação (opcional).
- **Cálculo automático do Lucro Líquido Real**:
  - `Lucro Líquido Real = Valor Arrecadado − Custo do Perfume − Frete`
- Edição e exclusão rápidas com confirmação e opção de desfazer.

### 3. Aba "Resumo / Configurações & Backup"
- **Resumo Geral Consolidado** (`Vendas Diretas + Rifas Digitais`), permitindo alternar entre **Mês Selecionado** e **Geral (Todos os Meses)**, com barra proporcional visual e **Histórico por Mês** clicável.
- **Salvamento local automático em camada dupla (`IndexedDB` + `localStorage`)**: funciona sem internet, abre instantaneamente no celular e preserva seus dados mesmo fechando o aplicativo.
- **Sistema Completo de Backup e Restauração**:
  - **Exportar Backup (`.json`)**: baixa todos os dados (perfumes, meses e rifas) em um arquivo datado, ex.: `clube-da-perfumaria-backup-2026-12-25.json`.
  - **Importar / Restaurar Backup (`.json`)**: valida o arquivo, exibe uma prévia com a quantidade de perfumes, rifas e meses encontrados e permite **Substituir tudo** (ideal para celular novo) ou **Mesclar sem duplicar**.

---

## Estrutura do Projeto

```text
gestor-perfumes/
├── index.html              # Estrutura semântica mobile-first, 3 abas e bottom sheets
├── manifest.webmanifest    # Manifesto PWA (nome, ícones, cores, modo standalone)
├── sw.js                   # Service Worker para cache e funcionamento 100% offline
├── vercel.json             # Cabeçalhos ideais para deploy PWA na Vercel
├── README.md               # Documentação completa de uso, deploy e migração
├── css/
│   └── styles.css          # Design system responsivo, barra inferior fixa e animações
├── js/
│   ├── app.js              # Controlador principal, eventos, formulários e ciclo PWA
│   ├── db.js               # Persistência IndexedDB + localStorage e Backup/Restauração JSON
│   ├── format.js           # Formatação BRL (R$), datas brasileiras, parsing numérico e segurança
│   ├── state.js            # Cálculos puros de lucro, margem, rifas e histórico mensal
│   └── ui.js               # Renderização das abas, cards, seletor de mês e toasts
└── icons/
    ├── icon-192.png        # Ícone PWA 192×192 (Android / Chrome)
    ├── icon-512.png        # Ícone PWA 512×512 (Splash screen / Android)
    ├── apple-touch-icon.png# Ícone 180×180 (iPhone / iPad Safari)
    └── favicon-32.png      # Favicon do navegador
```

> **Arquitetura sem dependências externas de build**: o aplicativo foi desenvolvido em HTML5, CSS3 e JavaScript ES Modules puros. Isso significa carregamento instantâneo no celular, zero necessidade de compilar pacotes e deploy imediato na Vercel.

---

## Como Testar Localmente no Computador

Como o aplicativo usa ES Modules e Service Worker, abra-o por meio de um servidor HTTP local (não clicando duas vezes no `index.html`):

```bash
# Entre na pasta do projeto
cd gestor-perfumes

# Opção 1: usando Python 3 (já instalado na maioria dos sistemas)
python3 -m http.server 8080

# Opção 2: usando Node.js
npx serve -l 8080
```

Depois, abra `http://localhost:8080` no navegador. Para simular a tela de celular no Chrome/Edge, pressione `F12` e clique no ícone de celular (**Toggle Device Toolbar**).

---

## Como Fazer Deploy Gratuito na Vercel

Você pode publicar seu aplicativo online (com HTTPS gratuito, requisito obrigatório para instalar PWA no celular) de duas formas:

### Opção A — Pelo Site da Vercel + GitHub (Mais fácil e recomendado)
1. Crie uma conta gratuita no [GitHub](https://github.com) e crie um novo repositório (ex.: `gestor-perfumes`).
2. Envie todos os arquivos da pasta `gestor-perfumes/` para esse repositório:
   ```bash
   cd gestor-perfumes
   git init
   git add .
   git commit -m "Versão inicial do Clube da Perfumaria PWA"
   git branch -M main
   git remote add origin https://github.com/tassylamiranda123-jpg/gestor-perfumes.git
   git push -u origin main
   ```
3. Acesse [vercel.com](https://vercel.com) e faça login usando sua conta do **GitHub**.
4. Clique em **"Add New..." → "Project"**.
5. Selecione o repositório `gestor-perfumes` e clique em **"Import"**.
6. Em **Framework Preset**, deixe **Other** (sem comando de build, pois é um site estático).
7. Clique em **"Deploy"**.
8. Em menos de 30 segundos, a Vercel gerará seu link HTTPS permanente (ex.: `https://gestor-perfumes.vercel.app`).

### Opção B — Direto pelo Terminal com Vercel CLI
```bash
cd gestor-perfumes
npx vercel --prod
```
Siga as perguntas rápidas na tela (aceite os padrões pressionando Enter). Ao final, o terminal exibirá o link HTTPS publicado.

> O arquivo `vercel.json` já está configurado para evitar cache preso no `sw.js`, garantindo que futuras atualizações cheguem automaticamente ao seu celular.

---

## Como Instalar no Celular como Aplicativo (PWA)

Depois de abrir o link da Vercel no navegador do seu celular:

### No Android (Google Chrome)
1. Abra o link do app (ex.: `https://gestor-perfumes.vercel.app`) no **Google Chrome**.
2. Aguarde alguns segundos — pode aparecer o banner automático ou o botão **"Instalar no Celular"** dentro da aba **Resumo & Backup**.
3. Se preferir instalar manualmente:
   - Toque nos **três pontinhos (`⋮`)** no canto superior direito do Chrome.
   - Toque em **"Adicionar à tela inicial"** (ou **"Instalar aplicativo"**).
   - Confirme tocando em **"Instalar"**.
4. O ícone do **Clube da Perfumaria** aparecerá junto aos seus outros aplicativos e abrirá em tela cheia, sem barra de endereço!

### No iPhone / iPad (Safari)
> **Importante no iOS:** a instalação de PWA precisa ser feita pelo navegador **Safari** (não pelo Chrome ou navegador interno do Instagram/WhatsApp).

1. Abra o link do app no **Safari**.
2. Toque no ícone de **Compartilhar** (quadrado com seta para cima `⍐`) na barra inferior.
3. Role as opções para baixo e toque em **"Adicionar à Tela de Início"**.
4. Confira o nome (**Clube da Perfumaria**) e toque em **"Adicionar"** no canto superior direito.
5. Pronto! Abra o app sempre pelo ícone criado na tela inicial.

### Funcionamento Offline
Após abrir o app conectado à internet pela primeira vez, o Service Worker salva automaticamente toda a interface em cache. A partir daí, você pode cadastrar vendas, dar baixa em perfumes e consultar lucros **mesmo sem sinal ou sem Wi-Fi**.

---

## Passo a Passo: Backup e Migração para um Celular Novo

Como seus dados ficam armazenados localmente no seu aparelho (para máxima velocidade, privacidade e funcionamento offline), **se você trocar de celular ou formatar o aparelho**, basta seguir este passo a passo simples para transferir 100% do seu histórico:

### Parte 1 — No Celular Antigo (Fazer o Backup)
1. Abra o **Clube da Perfumaria**.
2. Toque na aba **"Resumo & Backup"** (ícone da direita na barra inferior).
3. Role até o card **"Backup & Restauração"**.
4. Toque no botão **"Exportar Backup (.json)"**.
5. O celular fará o download de um arquivo com a data de hoje no nome, por exemplo:
   `clube-da-perfumaria-backup-2026-12-25.json`
6. **Guarde esse arquivo em um lugar seguro fora do celular antigo**:
   - Envie para você mesmo no **WhatsApp** (conversa consigo mesmo), **OU**
   - Salve no **Google Drive** / **iCloud Drive** / **E-mail**.

### Parte 2 — No Celular Novo (Instalar e Restaurar 100% dos Dados)
1. No celular novo, baixe ou localize o arquivo `clube-da-perfumaria-backup-AAAA-MM-DD.json` que você salvou (ex.: baixe do WhatsApp ou Google Drive para a pasta *Downloads* ou *Arquivos* do aparelho).
2. Abra o link do seu aplicativo na Vercel (Chrome no Android ou Safari no iPhone) e **instale-o novamente na tela inicial** seguindo o guia acima.
3. Abra o aplicativo instalado **Clube da Perfumaria**.
4. Vá na aba **"Resumo & Backup"**.
5. Toque no botão **"Importar / Restaurar Backup (.json)"**.
6. Selecione o arquivo `clube-da-perfumaria-backup-AAAA-MM-DD.json`.
7. O aplicativo validará o arquivo e mostrará o resumo na tela (quantos perfumes, rifas e meses existem no backup).
8. Deixe selecionada a opção **"Substituir tudo (Recomendado para celular novo)"** e toque em **"Confirmar Restauração"**.
9. Pronto! Todos os seus perfumes, meses anteriores, vendas realizadas e rifas digitais estarão 100% restaurados no celular novo e salvos offline.

> **Boa prática:** crie o hábito de tocar em **"Exportar Backup (.json)"** uma vez por semana (ou sempre ao fechar o mês) e enviar o arquivo para seu Google Drive/iCloud ou WhatsApp pessoal. Assim seus registros financeiros estarão sempre protegidos contra perda ou roubo do aparelho.
