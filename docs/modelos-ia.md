# Modelos para gerar na IA (Tencent HY 3D)

33 modelos. **Dez já estão no jogo** (24/12/2026); faltam 23.

**O que mais rende agora, nesta ordem:**

1. `rosto-01`: é o piloto dos rostos. Entra no jogo e eu confiro antes de você gerar os outros sete.
2. `torcedor-03` a `torcedor-08`: hoje a torcida inteira sai de três pessoas.
3. `tecnico-02`, `seguranca-01`, `fotografo-01` e `gandula-01`: beira do campo e cenas da carreira.
4. `taca-copa` e `taca-acesso`: hoje são a taça da liga com outras cores.

## Como gerar

| Tela | O que pôr |
|---|---|
| **Geometry Generation** | V3.1 e o texto do item. **Faces: 500k, e 1.5M nos rostos.** Dos dez que vieram, nove tinham só 50 mil. Em pessoa, ligue *A-pose* se aparecer. |
| **Download** | **FBX**, cinza mesmo. Nome do item no arquivo (`torcedor-01.fbx`), tudo numa pasta só, e me diga qual é. |

Retopology, UV e Texture Painting do site **não**: testados em 24/12/2026, perdem qualidade. Quanto mais faces vier no cinza, melhor: dedo, dobra de roupa e traço do rosto só existem se vierem no modelo.

*Component Splitting* só como teste, numa pessoa: se separar cabelo, camisa e calça sem estragar a forma, a pintura fica mais precisa.

Todos os textos cabem nos 500 caracteres. **Tem uma imagem do modelo?** Use *Image to Geometry*: costuma sair melhor que o texto.

**Vale refazer quando:** o braço estiver colado no corpo, a mão vier com dedos grudados, aparecer letra ou marca, ou o rosto vier com cabelo ou boca aberta.

**Nunca usar** foto de pessoa real, camisa de clube nem marca, no texto ou na imagem.

## O que eu faço com cada um

O cinza chega com muitas faces e sem cor. Aqui ele é posto em escala, separado por região (pele, cabelo, camisa, metal, madeira) e reduzido em dois ou três níveis. Luz ambiente, quina e fresta são medidas no original e guardadas em cada ponto; cor, trama e desgaste saem daí por código, e por isso dá para trocar a cor de qualquer parte.

| Modelo | No jogo |
|---|---|
| Torcida e gente do campo | Recebe esqueleto: senta, levanta, bate palma e pula. Camisa, pele e cabelo variam de pessoa para pessoa. Na arquibancada vira figura pronta: são 12.909 lugares. |
| Rostos (a fazer) | A malha do jogo será encostada no modelo, para editor, expressão, cabelo e barba continuarem funcionando. |
| Taças, banco, vestiário | Entram como estão, com menos faces e material de metal, madeira, plástico e tecido. |

A chuteira, a bola, a rede, o gramado, o uniforme e o estádio ficam por código: precisam se mexer, trocar de cor ou se repetir, e o gerador não ajuda nisso.

### A oficina

Para quem for pôr o próximo no jogo:

1. Copiar o `.fbx` para `modelos/` (fora do git: são 90 MB) e rodar `python -I tools/modelos/fbx.py`.
2. Escrever a receita em `tools/modelos/receitas.js`: de qual arquivo vem, altura, marcas que separam as regiões, materiais e níveis.
3. Abrir `http://localhost:5184/tools/modelos/oficina.html` e conferir pelo console: `O.folha([await O.vista('nome')])`.
4. Rodar `python -I tools/modelos/grava.py` e, no console, `await O.grava('nome')`: sai `assets/modelos/nome.bin`, que é o que vai para o git.

## Direitos

Lido em 23/12/2026 nos documentos do próprio site ([termo](https://docs.qq.com/doc/DSHRnRWp2YUVuQXJv), de 06/02/2026, e [política de uso](https://docs.qq.com/doc/DSHFRaU96UWVhRVZV), de 27/12/2025):

- O que você gera passa a ser seu (item 6.3). Não achei restrição a jogos.
- Ao publicar, avise que há modelos feitos com IA (6.6). Uma linha nos créditos resolve; eu coloco.
- Não pode usar robô para gerar ou baixar (4.4 g). Por isso eu não posso gerar por você.
- O termo fala em "território designado" sem dizer qual. No modelo aberto deles, União Europeia, Reino Unido e Coreia do Sul ficam de fora. Se um dia o jogo for lançado lá, confira antes.

Não sou advogado; é um resumo do que li.

## 1. Pilotos

Um de cada tipo. Dois já foram; falta o do rosto.

### torcedor-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Full body of a fictional 30 year old man, light brown skin, short dark hair, light stubble. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white short sleeved football shirt with no print, dark blue jeans, gray sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-01

```text
Head and neck of a fictional male football player, 24 years old, medium brown skin, strong jaw, broad nose, full lips. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### taca-liga (Taça Pindorama)

**Já no jogo**, com 1,5 milhão de faces.

```text
Football championship trophy, original design: tall silver cup made of two stylized wings that rise from a narrow stem and hold a faceted golden ball, fine engraved lines, round black marble base with an empty metal plate. Polished metal. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

## 2. Torcida

É o que mais ocupa a tela. Cada pessoa nova deixa a arquibancada menos repetida. A cor da camisa eu pinto aqui, com a de cada time.

### torcedor-02

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Full body of a fictional 25 year old woman, dark brown skin, long braids tied back. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white short sleeved football shirt with no print, black leggings, white sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-03

```text
Full body of a fictional 65 year old man, fair skin, gray hair, gray moustache, big belly. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white short sleeved football shirt with no print, a plain white cap, beige trousers, brown shoes. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-04

```text
Full body of a fictional 20 year old man, black skin, short afro hair. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white hooded sweatshirt with the hood down, gray cargo trousers, sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-05

```text
Full body of a fictional 40 year old heavy man, tan skin, shaved head, full dark beard. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white short sleeved football shirt with no print over a long sleeved gray undershirt, dark jeans, boots. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-06

```text
Full body of a fictional 35 year old woman, fair skin, shoulder length curly red hair. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white zipped jacket, a plain white scarf around the neck, blue jeans, ankle boots. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-07

```text
Full body of a fictional 50 year old woman, brown skin, short gray hair, simple glasses. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white short sleeved football shirt with no print, wide dark trousers, flat shoes. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### torcedor-08

```text
Full body of a fictional 28 year old man, East Asian features, medium straight black hair. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing an open plain gray jacket over a plain white short sleeved football shirt with no print, black jeans, sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

## 3. Rostos

Cada um vira a base de um dos oito formatos de rosto do editor: 01 Quadrado, 02 Redondo, 03 Longo, 04 Anguloso, 05 Largo, 06 Delicado, 07 Oval, 08 Triangular. Sem cabelo e sem barba de propósito: os do jogo entram por cima, e os controles e as expressões continuam funcionando.

### rosto-02

```text
Head and neck of a fictional male football player, 21 years old, very dark skin, round face, wide nose, high cheekbones. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-03

```text
Head and neck of a fictional male football player, 29 years old, fair skin with light freckles, long narrow face, straight nose, thin lips. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-04

```text
Head and neck of a fictional male football player, 33 years old, olive skin, angular face, prominent aquiline nose, light forehead lines. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-05

```text
Head and neck of a fictional male football player, 26 years old, light skin, East Asian features, wide face, soft cheekbones, short nose. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-06

```text
Head and neck of a fictional male football player, 19 years old, light brown skin, slim young face, small chin, soft features. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-07

```text
Head and neck of a fictional male football player, 36 years old, dark brown skin, oval face, heavy brow, deep set eyes, mature lines around the mouth. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### rosto-08

```text
Head and neck of a fictional male football player, 27 years old, tanned skin, triangular face, high cheekbones, narrow chin, slightly crooked nose. Completely bald, smooth scalp, clean shaven, eyes open looking ahead, mouth closed, neutral face, ears fully visible, neck cut flat at the base. Realistic skin with pores, not resembling any real person. No hair, beard, jewelry or clothing. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

## 4. Em volta do campo

Aparece em toda câmera baixa, na repetição e na comemoração; os técnicos servem também para a carreira. Hoje há bancos com reservas, dois técnicos e seis câmeras com operador; os dois técnicos são a mesma pessoa.

### tecnico-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Full body of a fictional 52 year old man, fair skin, short gray hair, trimmed gray beard. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a dark tailored suit with an open collar white shirt, no tie, black leather shoes. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### tecnico-02

```text
Full body of a fictional 44 year old woman, brown skin, dark hair in a low ponytail. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain dark training jacket zipped halfway, plain dark training trousers, white sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### seguranca-01

```text
Full body of a fictional 38 year old strong man, dark skin, shaved head. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing an orange high visibility vest over a black polo shirt, black trousers, black boots. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### fotografo-01

```text
Full body of a fictional 31 year old woman, tan skin, short dark hair. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain light gray sleeveless vest with pockets over a dark long sleeved shirt, dark trousers, sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### gandula-01

```text
Full body of a fictional 22 year old man, light brown skin, short curly hair. Relaxed A-pose: arms straight, 40 degrees away from the body, fingers slightly apart, legs apart, feet flat, looking ahead, neutral face. Wearing a plain white tracksuit jacket, plain dark shorts, long white socks, sneakers. Empty hands. Realistic proportions, game character. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### banco-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Football team dugout: curved clear polycarbonate roof on a dark metal frame, low side panels, one row of eight padded bucket seats in dark gray, thin concrete floor. Clean modern design. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### camera-tv-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Professional broadcast television camera with a large box lens, viewfinder and two handles, mounted on a heavy tripod with a fluid head, dark gray and black. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### camera-foto-01

```text
Professional photo camera with a long white telephoto lens attached to a black monopod. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

## 5. Taças, vestiário e luva

Para a carreira e os menus, onde a peça fica parada e perto.

### taca-copa (Copa Bola de Meia)

```text
Football cup trophy, original design: golden chalice with two curved handles holding a football made of rolled-up knitted socks, sculpted in silver, hexagonal green marble base with an empty metal plate. Polished metal. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### taca-acesso (Troféu do Acesso)

```text
Football trophy, original design: bronze spiral staircase rising around a slim column with a small football at the top, square black stone base with an empty metal plate. Brushed and polished metal. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### armario-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
One module of a modern football locker room: open light wood locker with a top shelf, a hanging rail with one empty hanger, side panels, and a padded dark bench seat in front. Straight sides, so that copies can stand side by side. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### quadro-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Tactics board on a wheeled metal stand: white magnetic board with only the green lines of a football pitch, a few round red and blue magnets, a marker tray. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### maca-01

```text
Physiotherapy table with a padded dark blue top, metal legs, and two folded white towels on it. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### bolas-01

```text
Open rope net bag lying on the floor with ten plain white footballs with light gray panels, some of them outside the bag. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### entrevista-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
Press conference table: long table with a plain dark blue front panel, two microphones on flexible necks, one clear water bottle without a label, one empty chair behind it. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```

### luva-01

**Já no jogo.** Só vale gerar de novo com mais faces.

```text
One goalkeeper glove for the right hand, fingers straight and slightly apart, thick soft palm, plain white back of the hand with light gray panels, wide wrist strap, empty wrist opening. Original design. Single object, centered, light gray background, soft even light, no shadows, no text, no logos.
```
