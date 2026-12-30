# Calcolo Bolletta

Applicazione web gratuita per ripartire una bolletta elettrica tra due appartamenti. Il contascatti progressivo misura il consumo dell'Appartamento 1; all'Appartamento 2 viene attribuito il consumo residuo del periodo.

## Pubblicazione gratuita su GitHub Pages

1. Accedi a GitHub e crea un nuovo repository, per esempio `calcolo-bolletta`.
2. Estrai questo pacchetto e carica nel repository **tutti i file**, compresa la cartella `.github`.
3. Apri **Settings → Pages** nel repository.
4. In **Build and deployment → Source**, seleziona **GitHub Actions**.
5. Apri la scheda **Actions** e attendi il completamento del flusso “Pubblica su GitHub Pages”.
6. Il sito sarà disponibile all'indirizzo `https://NOMEUTENTE.github.io/calcolo-bolletta/`.

Ogni modifica inviata al ramo `main` produrrà automaticamente una nuova pubblicazione.

### Se non vedi la cartella `.github` su Mac

La cartella è nascosta perché il nome inizia con un punto. Nel Finder premi:

`Command + Shift + .`

La cartella apparirà in trasparenza. All'interno deve essere presente:

`.github/workflows/deploy.yml`

Nel pacchetto è inclusa anche una copia visibile chiamata
`WORKFLOW-GITHUB-PAGES.yml`. È solo una copia di controllo: GitHub esegue
automaticamente il workflow soltanto quando il file si trova nel percorso
`.github/workflows/deploy.yml`.

## Prova sul computer

Richiede Node.js 22 o successivo:

```bash
npm install
npm run dev
```

Per verificare la versione finale:

```bash
npm run build
npm run preview
```

## Calcoli

### Luce

La modalità luce conserva la logica esistente: contascatti progressivo per l'Appartamento 1, consumo residuo per l'Appartamento 2, confronto tra ripartizione proporzionale e ripartizione con quota fissa e quota potenza divise al 50%. I relativi calcoli non sono stati modificati.

### Acqua

La modalità acqua usa letture progressive in m³, consumo totale fatturato e importo totale della bolletta. Mostra due criteri: importo interamente proporzionale ai consumi; oppure quota fissa inserita dall'utente divisa al 50% e parte restante ripartita in proporzione ai m³. Quota fissa e quota potenza sono facoltative per luce e acqua: se mancano, l'importo resta nella parte ripartita a consumo e, senza alcuna quota, vale solo il criterio proporzionale. Nello storico una quota mancante è salvata come 0. È uno strumento di ripartizione di una bolletta esistente, non un motore di calcolo delle tariffe ufficiali del gestore. Le bozze di luce e acqua sono salvate separatamente e in automatico nel localStorage del dispositivo.


- differenza contascatti = lettura attuale − lettura precedente;
- prezzo medio = importo totale ÷ consumo totale del periodo;
- quota Appartamento 1 = differenza contascatti × prezzo medio;
- quota Appartamento 2 = importo totale − quota Appartamento 1.
- la quota dell'Appartamento 1 è arrotondata al centesimo, quindi la somma delle due quote coincide sempre con il totale.

Nei campi la virgola separa i decimali e il punto le migliaia: `12.345` vale dodicimilatrecentoquarantacinque, `12,345` vale dodici virgola trecentoquarantacinque.

Le letture sono progressive, mentre il consumo della bolletta riguarda esclusivamente il periodo fatturato. Tutti i calcoli avvengono nel browser. Senza accesso allo storico nessun dato lascia il dispositivo.

## Storico bollette su Supabase

Dopo l'accesso si possono salvare, riaprire, modificare ed eliminare le bollette di luce e acqua. Il calcolo resta utilizzabile anche senza accesso.

La sessione termina un'ora dopo l'accesso, anche se l'app è in uso. All'uscita o alla scadenza viene revocata su Supabase e cancellata dal browser.

Nella sezione **Rilevazioni** si annotano le letture del contatore dell'Appartamento 1 e del contatore generale, per luce e acqua. Il consumo dell'Appartamento 2 si ricava per differenza. L'app mostra il consumo dalla rilevazione precedente e permette di richiamare una lettura mentre si compila la bolletta.

Configurazione, da fare una sola volta nella dashboard del progetto Supabase:

1. **SQL Editor → New query**: incolla il contenuto di `supabase/schema.sql` e premi **Run**. Ripeti con `supabase/rilevazioni.sql`.
2. **Authentication → Users → Add user → Create new user**: come email scrivi `NOMEUTENTE@jackpinna-boop.github.io`, scegli la password e lascia attivo **Auto Confirm User**. Nell'app si entra scrivendo solo `NOMEUTENTE`. L'indirizzo non riceve posta, quindi il recupero password via email non funziona. Non eliminare l'utente per cambiare password: si cancellerebbero anche le sue bollette.
3. **Authentication → Sign In / Providers**: disattiva **Allow new users to sign up**, così nessun altro può registrarsi.
4. **Settings → API Keys**: copia la **Publishable key** in `src/supabase.ts`. È una chiave pubblica. Non inserire mai nel codice la password, una Secret key o la `service_role`.

Con il piano gratuito Supabase mette in pausa i progetti poco usati: se lo storico non risponde, apri la dashboard e riattiva il progetto.
