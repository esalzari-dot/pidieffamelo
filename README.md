# pidieffamelo: Foto in PDF

PWA per Android: scegli una o più foto dalla galleria e ne ricavi un PDF. Tutto avviene sul telefono, senza server.

## Pubblicare su Cloudflare (piano gratuito)

**Dal browser:** dashboard Cloudflare > **Workers & Pages** > **Create application** > **Get started** > **Drag and drop your files**. Dai un nome al progetto, carica la cartella `public` (o un suo zip) e premi **Deploy site**.
Per aggiornare: apri il progetto > **Create a new deployment** e carica di nuovo la cartella.

**Da terminale**, in questa cartella (in alternativa, crea un Worker con file statici):

    npx wrangler deploy

## File

- `public/app.js`: interfaccia, lettura e rotazione delle foto
- `public/pdf.js`: impaginazione e scrittura del PDF
- `public/sw.js`: uso offline e ricezione da Galleria > Condividi
- `public/_headers`: regole di sicurezza; l'app può contattare solo il proprio sito

## Uso offline e aggiornamenti

Alla prima apertura l'app si salva sul telefono, poi usa solo quella copia. Con internet attivo, Chrome può controllare da solo se `sw.js` è cambiato (pochi KB); senza internet non succede nulla.

Per distribuire una modifica **aumenta `VERSION` in `public/sw.js`**, poi pubblica. I telefoni la scaricano quando aprono l'app con internet e la usano dall'apertura successiva.
