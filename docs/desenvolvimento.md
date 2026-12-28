# Desenvolvimento

```powershell
npm install
npm run iniciar      # abre o app
npm run instalador   # gera instalador/
```

`electron/` cuida da janela, da configuração e da página da prévia; as telas ficam em `pc/`. Nenhuma chave entra no código nem no instalador.

## Versões

Cada commit na `main` gera e publica uma versão nova (`.github/workflows/publicar.yml`), exceto quando só muda a documentação. O app procura atualizações ao abrir e a cada 3 horas, baixa em segundo plano e instala ao fechar ou em **Reiniciar**.

## Destaque do Início

`pc/destaque.js` sorteia seis títulos em alta, alternando filme e série, com gêneros variados e sem os das últimas aberturas. As setas do teclado também navegam.

Depois de 1,5 segundo no mesmo título, o trailer carrega escondido, até sumir o ícone que o YouTube põe no centro. Então toca até 45 segundos do trailer, sem som; com o som ligado, vai até o fim. O vídeo só aparece quando chega a 1080p, ou após 7 segundos com a qualidade que houver. Só existe um vídeo por vez, criado na hora e removido ao trocar de título, rolar a página ou sair do Início. Os vídeos vêm do TMDB, que aponta para o YouTube. Eles não são adiantados e podem ser desligados no ícone de monitor.

O YouTube recusa tocar em arquivo local, então o programa serve a página da prévia em um endereço `localhost`, visível só neste computador.

## Cache

As respostas do TMDB ficam guardadas por até 7 dias e são renovadas por trás depois de 1 hora. As capas usam o cache do navegador, de até 1 GB. Tudo fica em `%APPDATA%\Meu Catalogo`.

## Testes

`npm run testar` usa mouse e teclado nas telas, dentro do Chrome. `npm run testar-programa` testa o programa em Electron, com um trailer real; com o caminho de um `.exe`, testa o empacotado. Os dois usam a chave já cadastrada no programa deste computador.
