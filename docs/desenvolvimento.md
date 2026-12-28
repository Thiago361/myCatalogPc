# Desenvolvimento

```powershell
npm install
npm run iniciar      # abre o app
npm run instalador   # gera instalador/
```

`electron/` cuida da janela, da configuração e da página da prévia; as telas ficam em `pc/`. Nenhuma chave entra no código nem no instalador.

## Versões

Cada commit na `main` gera e publica uma versão nova (`.github/workflows/publicar.yml`), exceto quando só muda a documentação. O app procura atualizações ao abrir e a cada 3 horas, baixa em segundo plano e instala ao fechar ou em **Reiniciar**. O botão **Procurar atualização**, no painel do ícone de monitor, faz isso na hora e mostra o andamento.

## Destaque do Início

`pc/destaque.js` sorteia seis títulos em alta, alternando filme e série, com gêneros variados e sem os das últimas aberturas. As setas do teclado também navegam.

O trailer começa a carregar assim que o título muda e toca até 45 segundos, sem som; com o som ligado, vai até o fim. O player do YouTube fica aberto e só troca de vídeo, o que é bem mais rápido que abrir outro; ele é fechado ao rolar a página, sair do Início ou desligar as prévias. O vídeo aparece quando chega a 1080p, ou após 2,5 segundos com a qualidade que houver. `electron/main.js` esconde só o botão do centro e o sombreado que o YouTube deixa por uns 4 segundos; se o botão não puder ser escondido, a prévia espera ele sumir. Os vídeos vêm do TMDB, que aponta para o YouTube. Eles não são adiantados e podem ser desligados no ícone de monitor.

O YouTube recusa tocar em arquivo local, então o programa serve a página da prévia em um endereço `localhost`, visível só neste computador.

## Player

O endereço cadastrado abre em uma `<webview>`, dentro da janela. Ela só aceita `https`, não abre outras janelas e não tem acesso ao programa. `electron/aviso.js` roda ao lado da página e avisa quando o vídeo acaba, para oferecer o próximo episódio. A tela cheia é sempre a da janela, controlada por `full()` em `electron/main.js`: o botão do app, o do player, Esc e F11 passam por ela (teste: `testes/tela-cheia.js`). Fora do Electron, como nos testes, é um iframe.

Pode haver vários players, em `players` no `config.json`. Quando mais de um serve, `pc/player.js` pergunta na primeira vez e guarda a escolha por título, em `escolhas`; os próximos episódios usam o mesmo.

## Cache

As respostas do TMDB ficam guardadas por até 7 dias e são renovadas por trás depois de 1 hora. As capas usam o cache do navegador, de até 1 GB. Tudo fica em `%APPDATA%\Meu Catalogo`.

## Testes

`npm run testar` usa mouse e teclado nas telas, dentro do Chrome. `npm run testar-programa` testa o programa em Electron, com um trailer real; com o caminho de um `.exe`, testa o empacotado. Os dois usam a chave já cadastrada no programa deste computador.
