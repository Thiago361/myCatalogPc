# Meu Catálogo

Catálogo de filmes, séries e animes para Windows, com dados do TMDB.

<p align="center">
  <a href="https://github.com/Thiago361/myCatalogPc/releases/latest/download/Meu-Catalogo-Instalador.exe"><img src="recursos/baixar.svg" alt="Baixar para Windows" width="300"></a>
</p>

## Instalar

Clique no botão, abra o arquivo baixado e pronto: o atalho aparece na Área de Trabalho. O instalador não é assinado; se o Windows avisar, clique em **Mais informações > Executar assim mesmo**. Depois disso, o app se atualiza sozinho.

Na primeira vez, o app pede:

- **Chave do TMDB**: gratuita, em <https://www.themoviedb.org/settings/api>. Use o "Token de leitura da API".
- **Player** (opcional): o endereço do seu player, com `{id}`, `{season}` e `{episode}`. O app não traz nenhum.

Esses dados ficam só no computador, em `%APPDATA%\Meu Catalogo`.

## Desenvolver

```powershell
npm install
npm run iniciar      # abre o app
npm run instalador   # gera instalador/
```

`electron/` cuida da janela, da configuração e da página da prévia; as telas ficam em `pc/`. Nenhuma chave entra no código nem no instalador.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Versões

Cada commit na `main` gera e publica uma versão nova (`.github/workflows/publicar.yml`), exceto quando só muda a documentação. O app procura atualizações ao abrir e a cada 3 horas, baixa em segundo plano e instala ao fechar ou em **Reiniciar**.

## Atalhos

| Tecla ou mouse | O que faz |
|---|---|
| Esc, Backspace, Alt+← ou o botão voltar do mouse | Volta |
| `/` ou Ctrl+K | Busca |
| ← e → no Início | Troca o destaque |
| F11 | No player, vídeo em tela cheia |

Com o foco dentro do vídeo, as teclas vão para o player; use o Voltar da barra.

## Janela

Minimizar, maximizar, restaurar e arrastar as bordas são os do Windows. O ícone de monitor oferece formatos e tamanhos prontos e abre **Conta e player**. O app reabre com o último tamanho e posição.

## Destaque do Início

`pc/destaque.js` sorteia seis títulos em alta, alternando filme e série, com gêneros variados e sem os das últimas aberturas. As setas do teclado também navegam.

Depois de 1,5 segundo no mesmo título, o trailer carrega escondido, até sumir o ícone que o YouTube põe no centro. Então toca até 45 segundos do trailer, sem som; com o som ligado, vai até o fim. O vídeo só aparece quando chega a 1080p, ou após 7 segundos com a qualidade que houver. Só existe um vídeo por vez, criado na hora e removido ao trocar de título, rolar a página ou sair do Início. Os vídeos vêm do TMDB, que aponta para o YouTube. Eles não são adiantados e podem ser desligados no ícone de monitor.

O YouTube recusa tocar em arquivo local, então o programa serve a página da prévia em um endereço `localhost`, visível só neste computador.

## Cache

As respostas do TMDB ficam guardadas por até 7 dias e são renovadas por trás depois de 1 hora. As capas usam o cache do navegador, de até 1 GB. Tudo fica em `%APPDATA%\Meu Catalogo`.

## Testes

`npm run testar` usa mouse e teclado nas telas, dentro do Chrome. `npm run testar-programa` testa o programa em Electron, com um trailer real; com o caminho de um `.exe`, testa o empacotado. Os dois usam a chave já cadastrada no programa deste computador.
