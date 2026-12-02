# Licenças de terceiros

## Conteúdo de regras
Este projeto inclui material do System Reference Document 5.2.1 ("SRD 5.2.1") da Wizards of the Coast LLC, disponível em https://www.dndbeyond.com/srd, licenciado sob a Creative Commons Attribution 4.0 International License (https://creativecommons.org/licenses/by/4.0/legalcode). A atribuição completa aparece no README e dentro do app.

## Mesa de dados (física 3D)
O arquivo `src/vendor/dice-box-threejs.js` é o pacote **@3d-dice/dice-box-threejs** 0.0.12 (Frank Ali / 3D Dice), distribuído sob a licença MIT, sem alterações (build UMD já minificado). Ele traz embutidos o **three.js** (MIT, Copyright 2010-2022 Three.js Authors, aviso mantido no próprio arquivo) e o **cannon-es** (MIT, Copyright (c) 2015 cannon.js authors). O build o coloca no HTML como texto inerte, e o app só o executa no primeiro lançamento na mesa. O app não usa texturas nem sons do pacote.

```
MIT License

Copyright (c) 2022 3D Dice

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Dado 3D simples (alternativa)
Usado quando a mesa não está disponível (sem WebGL, desligada pela pessoa, ou rolagem com d4). Os arquivos `src/ui/styles/45-die3d.css` e `src/ui/components/die3d.js` adaptam o pacote **die-3d** 1.1.6 de Randy Vroegop (repositório `vroegop/dice-webcomponent` no GitHub), distribuído sob a licença MIT.

Adaptações: sem custom element nem shadow DOM; seletores com escopo `.die3d-dN`; o valor final de cada dado é recebido do motor de regras (a animação nunca sorteia); destaque de crítico/falha crítica e de dado descartado por cor.

```
MIT License

Copyright (c) 2023 Randy Vroegop

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
