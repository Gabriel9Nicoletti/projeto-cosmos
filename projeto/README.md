# PetNet — propostas, confirmação do cliente e avaliações

## Como atualizar
1. Faça uma cópia de segurança da pasta atual do PetNet.
2. Extraia o ZIP desta versão.
3. Copie os arquivos da pasta extraída para a pasta do projeto, substituindo os arquivos com o mesmo nome.
4. Mantenha a pasta `imagens` e os demais arquivos do projeto.
5. Abra `index.html` no navegador.

**Não limpe o armazenamento do navegador (`localStorage`).** Os dados existentes são mantidos.

## O que mudou nesta versão
- Em **Meus pedidos**, cada pedido tem uma seta para recolher ou mostrar os detalhes. O estado aberto é preservado depois de confirmar uma proposta ou enviar uma avaliação.
- Em **Pedidos recebidos**, o pet shop só pode enviar uma proposta quando oferece todos os serviços solicitados para todos os pets do pedido.
- O filtro principal mostra, por padrão, apenas pedidos que o pet shop consegue atender por completo. Também há filtros por tipo de serviço e por status.
- Ao enviar uma proposta, o pet shop abre o WhatsApp com uma mensagem pronta. O pedido fica como **Aguardando sua confirmação**; ele não é aceito automaticamente.
- O cliente confirma ou recusa a proposta na aba **Meus pedidos**.
- Depois da confirmação do cliente, os serviços aparecem em **Meus serviços**. O pet shop conclui cada serviço individualmente.
- Quando todos os serviços da proposta forem concluídos, o cliente pode avaliar o pet shop em **Meus pedidos**.
- As avaliações ficam salvas no navegador e podem ser consultadas em outros pedidos daquele pet shop, com média, nota e comentário.

## Compatibilidade com dados anteriores
Os pedidos e cadastros antigos continuam no `localStorage`. Os aceites gravados por versões anteriores são tratados como confirmações já realizadas, pois foram aceitos no fluxo antigo. Novas propostas seguem o processo de confirmação pelo cliente.

## Limitação do projeto
O PetNet continua sendo um projeto somente front-end: contas, dados e avaliações ficam no `localStorage` do navegador. Portanto, os dados não são compartilhados entre computadores ou navegadores. Para um serviço real, será necessário um back-end com banco de dados e autenticação segura.
