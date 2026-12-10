# Asset di Inquartato dell'Anno

I file in questa cartella sono opzionali. Se un'immagine o un suono elencato in `manifest.json` esiste, il gioco lo usa. Se manca, arriva il fallback: sprite pixel-art disegnati sul Canvas e effetti sonori generati con la Web Audio API.

Niente in questa cartella è obbligatorio per giocare.

## Grafica

Metti PNG (o WebP/GIF) con trasparenza, pensati per il filtro `pixelated`:

| Chiave | Percorso |
| --- | --- |
| Sfondo | `sprites/background.png` |
| Personaggio | `sprites/player.png` |
| Lasagna | `sprites/foods/lasagna.png` |
| Torta | `sprites/foods/torta.png` |
| Pizza | `sprites/foods/pizza.png` |
| Ciambella | `sprites/foods/ciambella.png` |
| Patatine | `sprites/foods/patatine.png` |
| Insalata | `sprites/foods/insalata.png` |
| Broccoli | `sprites/foods/broccoli.png` |
| Mela | `sprites/foods/mela.png` |

`player.png` viene stirato in orizzontale mentre il personaggio ingrassa: un disegno frontale, centrato, funziona meglio. Lo sfondo copre tutto il quadro e ai lati resta una maschera scura che mostra la corsia attiva.

## Audio

Per ogni effetto basta un file. Il gioco prova `.mp3`, poi `.wav`, poi `.ogg`.

| Effetto | Nome file |
| --- | --- |
| Cibo grasso | `audio/eat-fat` |
| Cibo salutare | `audio/eat-healthy` |
| Inizio stage | `audio/start` |
| Vittoria | `audio/win` |
| Click menu | `audio/ui` |
| Pausa | `audio/pause` |
