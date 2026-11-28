## Fluxo de trabalho com Git (obrigatório)
Nunca faça commit direto na main. Para cada tarefa:
1. `git checkout main && git pull`
2. `git checkout -b <pessoa>/<tarefa-curta>` (ex.: p1/extracao)
3. Commits pequenos; antes do push, rode localmente o que o CI roda na pasta que você mexeu.
4. `git push -u origin HEAD`
5. `gh pr create --base main --fill`
6. `gh pr checks --watch` e espere o CI terminar.
7. Se todos os checks passarem: `gh pr merge --squash --delete-branch`, depois `git checkout main && git pull`.
8. Se algum check falhar: leia o log com `gh run view --log-failed`, corrija, faça push de novo e volte ao passo 6. Nunca mergeie com check vermelho.
9. Se o merge der conflito: `git pull origin main`, resolva sem apagar código de outra pessoa, faça push e volte ao passo 6. Na dúvida sobre o código de outra pessoa, pare e me pergunte.
