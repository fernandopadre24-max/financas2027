# FinanceFlow - Gestão Financeira Inteligente

Este é um projeto Next.js robusto para gestão financeira, construído com React, Tailwind CSS, ShadCN UI e Firebase.

## Tecnologias Utilizadas

- **Frontend**: Next.js 15 (App Router), React 19
- **Estilização**: Tailwind CSS, ShadCN UI, Lucide Icons
- **Backend**: Firebase Authentication, Cloud Firestore
- **AI**: Google Genkit (Gemini 2.5 Flash)
- **Gráficos**: Recharts

## Como Migrar e Realizar o Deploy

Para levar este projeto para seu ambiente local ou produção:

### 1. Exportar do Firebase Studio
Use o botão de download no painel do Firebase Studio para baixar o arquivo `.zip` com todo o código-fonte.

### 2. Ambiente Local
- Extraia o arquivo.
- Instale as dependências: `npm install`.
- Execute o projeto em modo de desenvolvimento: `npm run dev`.
- O site estará disponível em `http://localhost:9002`.

### 3. Deploy para Produção (Firebase App Hosting)
Este projeto já está preparado para o **Firebase App Hosting**:
- Suba o código para um repositório no **GitHub**.
- No [Console do Firebase](https://console.firebase.google.com/), acesse a aba **App Hosting**.
- Clique em "Começar" e conecte seu repositório GitHub.
- Siga as instruções na tela. O Firebase detectará automaticamente as configurações do Next.js e fará o build através do arquivo `apphosting.yaml` incluído.

## Estrutura do Projeto

- `src/app`: Rotas e páginas da aplicação (Dashboard, Contas, Movimentações, etc).
- `src/components`: Componentes reutilizáveis e biblioteca de UI.
- `src/firebase`: Configurações, hooks personalizados e lógica de banco de dados.
- `src/ai`: Fluxos de inteligência artificial com Genkit.
- `docs/backend.json`: Blueprint da estrutura de dados e entidades.
