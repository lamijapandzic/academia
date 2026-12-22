# Postavljanje aplikacije s obavještenjima (Supabase + Vercel)

Ovo uputstvo vodi od praznih naloga do obavještenja koja stižu na telefone.
Treba ti oko sat vremena i računar. Sve usluge ispod imaju besplatan plan.

| Dio | Gdje | Čemu služi |
|---|---|---|
| Baza podataka | Supabase | čuva prijavljene telefone, planirane podsjetnike i uredništvo |
| Cron | Supabase (`pg_cron`) | svake minute kaže aplikaciji da pošalje podsjetnike koji su na redu |
| Aplikacija | Vercel | stranica koju telefoni otvaraju i server koji šalje obavještenja |
| Ključevi | `kljucevi.txt` | VAPID par (potpis obavještenja) i tajna za cron |

Ključeve, SQL za bazu, prvog administratora i cron dobijaš kao četiri fajla
(`1-baza.sql`, `2-administrator.sql`, `3-cron.sql`, `kljucevi.txt`). Ako ih
nemaš ili želiš nove: `npm run push:keys` pravi VAPID ključeve,
`openssl rand -base64 32` tajnu za cron, a SQL za bazu su fajlovi iz
`supabase/migrations/` (redom).

**Nikad ne stavljaj `kljucevi.txt` na GitHub i ne šalji ga nikome.**

---

## 1. Supabase (baza)

1. Otvori **supabase.com** → **Start your project** → prijavi se preko GitHuba.
2. **New project**:
   - Name: `seher`
   - Database Password: izmisli dugu lozinku i **zapiši je** (treba u koraku 1.5)
   - Region: **Central EU (Frankfurt)** — najbliže BiH i Turskoj
   - **Create new project**, sačekaj 1–2 minute.
3. Lijevo **SQL Editor** → **New query**:
   - zalijepi cijeli `1-baza.sql` → **Run**. Treba pisati *Success*. Pokreni samo jednom.
   - nova query: otvori `2-administrator.sql`, zamijeni `tvoj@email.ba` i
     `Ime Prezime` svojim podacima, zalijepi → **Run**.
4. **DATABASE_URL**: gore klikni **Connect** → izaberi **Transaction pooler**
   (port **6543**) → kopiraj adresu i u njoj zamijeni `[YOUR-PASSWORD]` lozinkom iz 1.2.
   Pooler je obavezan: Vercel ne može na direktnu (IPv6) adresu baze.
5. **DATABASE_CA**: **Project Settings → Database → SSL Configuration →
   Download certificate**. Otvori preuzeti fajl u Notepadu (ili TextEditu) i
   kopiraj sav tekst, od `-----BEGIN CERTIFICATE-----` do `-----END CERTIFICATE-----`.
   Aplikacija tim certifikatom provjerava da zaista razgovara s tvojom bazom.

## 2. Vercel (aplikacija)

1. Ako projekt još ne postoji: **vercel.com** → **Continue with GitHub** →
   **Add New… → Project** → **academia** → **Import** → *Root Directory*: **`seher`**.
2. **Settings → Environment Variables** — dodaj (Name / Value):
   - `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `CRON_SECRET` — iz `kljucevi.txt`
   - `VAPID_SUBJECT` — `mailto:` pa tvoj e-mail, npr. `mailto:ime@primjer.ba`
   - `DATABASE_URL` — iz koraka 1.4
   - `DATABASE_CA` — tekst certifikata iz koraka 1.5 (svi redovi)
   - `NEXT_PUBLIC_CONTENT_MODE` **ne dodaji**: aplikacija tada prikazuje sve
     tekstove, a one koji čekaju stručnu provjeru s oznakom. Obavještenja šalju
     samo tekstove koje je recenzent objavio. Ako želiš da se i u aplikaciji
     prikazuje samo odobreno, dodaj `NEXT_PUBLIC_CONTENT_MODE` = `production`.
3. **Deployments** → zadnji deploy → **⋯ → Redeploy**.
4. Provjera: otvori `https://TVOJA-ADRESA/api/push/config`. Treba pisati
   `"enabled":true`. Ako piše `false`, provjeri imena varijabli i uradi Redeploy.

## 3. Cron (slanje svake minute)

1. Supabase → **SQL Editor** → **New query**.
2. Otvori `3-cron.sql`, zamijeni `ADRESA-APLIKACIJE` adresom iz Vercela
   (npr. `seher-abc.vercel.app`, bez `https://`) → zalijepi → **Run**.
3. Nakon 2–3 minute u novoj query pokreni:
   `select status_code, created from net._http_response order by created desc limit 5;`
   Treba vidjeti `200`. `401` znači da se `CRON_SECRET` u Vercelu i u `3-cron.sql` ne poklapaju.

## 4. Uredništvo: šta smije ići na telefone

1. Otvori `https://TVOJA-ADRESA/admin`, prijavi se e-mailom iz koraka 1.3 i
   jednokratnom lozinkom iz `kljucevi.txt`, pa postavi svoju lozinku (najmanje 12 znakova).
2. **Sadržaj → Sinhronizuj iz koda**: svi tekstovi ulaze u red za provjeru.
3. Bez ikakvog odobrenja odmah rade: **vakat namaza, sehur i iftar** (samo vrijeme, bez vjerskog teksta).
4. Ostali podsjetnici (mubarek noći, džuma, bijeli dani, post ponedjeljkom i
   četvrtkom, odbrojavanje do ramazana…) šalju se tek kad ih recenzent u
   **Sadržaj → Vrsta: Tekst obavještenja** otvori, pročita, klikne **Odobri**, pa **Objavi**.
5. **Hadis dana, dova dana i zikr** ne objavljuj dok ih kvalifikovana osoba ne
   provjeri u izvoru (vidi `docs/PLAN.md`, politika tačnosti).

## 5. Telefoni

Svaki telefon mora jednom sam uključiti obavještenja:

1. Otvori adresu aplikacije i instaliraj je:
   - **Android (Chrome)**: ⋮ → **Instaliraj aplikaciju**
   - **iPhone (Safari)**: Dijeli → **Dodaj na početni ekran**, pa aplikaciju
     otvori **s početnog ekrana** (iOS 16.4 ili noviji).
2. **Postavke → Obavještenja → Uključi obavještenja** → dozvoli.
3. Izaberi kategorije i klikni **Pošalji probno obavještenje**.

### Gdje obavještenja ne stižu ili kasne

- iPhone/iPad stariji od iOS 16.4, ili aplikacija otvorena u Safariju umjesto s početnog ekrana.
- Telefoni bez Googleovih usluga (npr. noviji Huawei) u Chromeu.
- Agresivna štednja baterije (Xiaomi, Huawei, neki Samsung): obavještenje
  može kasniti. Rješenje: u postavkama baterije isključiti ograničenje za preglednik.
- Ako korisnik u postavkama telefona zabrani obavještenja za preglednik/aplikaciju.

Obavještenje stiže i kad je aplikacija zatvorena, jer ga šalje server.
