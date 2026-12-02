# 240+

Regarde YouTube et Twitch en consommant très peu de données, avec une image rendue plus nette par un filtre sur ton téléphone.

- **YouTube** (vidéos et lives) : lecture en direct en basse qualité (144p, 240p, 360p) avec le filtre de netteté.
- **Twitch** (lives et rediffusions) : basse qualité imposée automatiquement et filtre de netteté.
- **Twitch en différé** (facultatif, il faut un serveur) : le live est regardé avec 1 à 10 min de retard. Ce retard sert de réserve pendant les tunnels, et les pubs peuvent être accélérées (×4).
- **Données** : compteur du mois, limite de ton forfait et alerte avant de la dépasser.

## Contenu du dossier

| Dossier | À quoi il sert |
|---|---|
| racine (`index.html`, `app.js`, `style.css`, `sw.js`, `vendor/`…) | L'appli web, servie par GitHub Pages |
| `server/` | Le relais Twitch en différé (facultatif), à mettre sur un serveur en ligne |
| `test/` | Les tests utilisés pendant le développement (pas besoin de les mettre en ligne) |

---

## 1. Mettre l'appli en ligne avec GitHub Pages (gratuit, environ 5 min, depuis un PC)

1. Va sur **github.com** et connecte-toi (ou crée un compte gratuit).
2. En haut à droite, **+** → **New repository**.
   - Nom : `240plus` (par exemple)
   - Coche **Public**
   - **Create repository**
3. Sur la page du dépôt vide, clique sur **uploading an existing file**.
4. Ouvre le dossier `web/` du zip, sélectionne **tout ce qu'il contient** (les fichiers et le dossier `vendor`), et glisse-le dans la page.
   ⚠️ Glisse le **contenu** de `web/`, pas le dossier `web` lui-même : `index.html` doit être à la racine du dépôt.
5. En bas, **Commit changes**.
6. Va dans **Settings** → **Pages** (menu de gauche).
   - Source : **Deploy from a branch**
   - Branch : **main**, dossier **/ (root)** → **Save**
7. Attends 1 à 2 minutes et recharge la page : ton adresse s'affiche, du type
   `https://ton-pseudo.github.io/240plus/`

## 2. L'installer sur ton téléphone (Android, Chrome)

1. Ouvre ton adresse GitHub Pages dans **Chrome**.
2. Menu **⋮** → **Ajouter à l'écran d'accueil** → **Installer**.
3. Désormais, dans l'appli YouTube ou Twitch : **Partager** → **240+**, et la vidéo s'ouvre directement dans 240+.

Sur iPhone : Safari → Partager → **Sur l'écran d'accueil**. Le bouton « Partager vers 240+ » n'existe pas sur iPhone : copie-colle le lien.

## 3. Utiliser l'appli

- **Qualité** : Ultra (144p), Éco (240p) ou Confort (360p). L'appli explique ce que chacune consomme.
- **YouTube** : YouTube ne laisse pas un autre site choisir la qualité. Une fois la vidéo lancée, touche **⚙ → Qualité** dans le lecteur et choisis la qualité indiquée. Si le lecteur est en qualité plus haute, l'appli affiche un avertissement.
- **Twitch** : la qualité est choisie automatiquement.
- **Plein écran** : utilise le bouton **Plein écran** de 240+, sous la vidéo. Il garde le filtre de netteté et passe le téléphone en paysage. Le bouton plein écran des lecteurs YouTube et Twitch est masqué, parce qu'il ferait disparaître le filtre. Pour sortir : la croix en haut à gauche, ou le bouton retour du téléphone. Sur iPhone, la vidéo remplit l'écran et c'est à toi de tourner le téléphone.
- **Netteté** : réglable avec le curseur. Le filtre tourne sur le téléphone et ne consomme aucune donnée.
- **Données** : touche le compteur en haut à droite pour régler ta limite et le seuil d'alerte.

---

## 4. (Facultatif) Twitch en différé : meilleure image et réserve contre les tunnels

Avec un serveur 240+, les lives Twitch passent par lui :
- **Meilleure image** : le serveur récupère le live en 720p et le recompresse lui-même, bien plus efficacement que Twitch. Tu reçois du 480p (en Éco), plus net que le 360p de Twitch, pour moins de data. L'appli recalcule ensuite l'image en HD sur ton écran (« Agrandissement HD »).
- **Réserve contre les tunnels** : le live est regardé avec 1 à 10 min de retard.
- **Pubs** : repérées, et accélérables ×4.

| Qualité dans l'appli | Ce que le serveur envoie | Data estimée |
|---|---|---|
| Ultra | 360p optimisé | environ 170 Mo/h |
| Éco | 480p optimisé | environ 280 Mo/h |
| Confort | 720p optimisé | environ 540 Mo/h |

> YouTube n'est pas concerné : il n'est pas lu par le serveur.

### Option A : sur ton PC Windows (gratuit, pour tester)
1. Ouvre le dossier `server` et double-clique sur **`start-relay.bat`**.
2. La première fois, il installe ce qu'il faut (Python, FFmpeg, Cloudflared). Après chaque installation, **ferme la fenêtre et relance** le fichier. Il faut le faire 3 fois au maximum.
3. Une fois tout installé, deux fenêtres restent ouvertes, et une adresse s'affiche, du type `https://quelque-chose.trycloudflare.com`.
4. Dans l'appli 240+ : **Données** → **Adresse du serveur** → colle cette adresse.
5. Ouvre une chaîne Twitch dans 240+ : elle passe automatiquement par ton PC.

À savoir :
- Le PC doit rester allumé, avec les deux fenêtres ouvertes, pendant que tu regardes.
- L'adresse change à chaque lancement : il faut la recoller dans l'appli.
- Le PC utilise ta connexion internet de la maison pour récupérer le live en 720p (environ 3 Mbit/s).

### Option B : sur un serveur en ligne (toujours disponible)
Un VPS Linux, par exemple Hetzner, à partir d'environ 7 € par mois, avec une adresse en https.
```bash
sudo apt update && sudo apt install -y docker.io caddy
# dans le dossier server/ :
sudo docker build -t relais240 .
sudo docker run -d --restart unless-stopped -p 127.0.0.1:8000:8000 \
  -e ALLOWED_ORIGINS="https://mrgdeveloppement-source.github.io" relais240
echo 'relais.mondomaine.fr {
  reverse_proxy 127.0.0.1:8000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl restart caddy
```
Puis, dans l'appli : **Données** → **Adresse du serveur** : `https://relais.mondomaine.fr`.

La recompression demande environ 1 cœur de processeur par chaîne regardée en Éco, 2 en Confort. Un seul enregistrement par chaîne est partagé par tous les spectateurs.

### Réglages du serveur (variables d'environnement)
| Variable | Par défaut | Rôle |
|---|---|---|
| `ALLOWED_ORIGINS` | `*` | Adresse de ton appli, pour que seuls tes visiteurs puissent l'utiliser |
| `KEEP_SECONDS` | `900` | Réserve maximale gardée par chaîne (15 min) |
| `IDLE_STOP` | `300` | Arrêt de l'enregistrement 5 min après le dernier spectateur |
| `MAX_RECORDERS` | `20` | Nombre de chaînes enregistrées en même temps |
| `TRANSCODE_PRESET` | auto | Forcer un réglage x264 plus rapide (`veryfast`) sur un petit serveur |

## Limites à connaître

- **Sans serveur, pas de hors ligne ni de grosse réserve** : la vidéo vient en direct de YouTube ou Twitch, donc un long tunnel coupe quand même. Astuce : mets pause quelques secondes avant un tunnel, le lecteur charge un peu d'avance.
- **Filtre de netteté** : testé sur Chrome (moteur utilisé par Chrome et Edge sur Android et sur PC). Sur iPhone (Safari) et Firefox, le filtre peut ne pas s'appliquer : la vidéo reste lisible, mais sans le gain de netteté.
- **Données** : pour YouTube et Twitch en direct, le compteur est une **estimation** (durée × qualité), car le navigateur ne laisse pas mesurer un lecteur d'un autre site. Pour Twitch en différé, il est exact.
- **Pubs** : elles restent. En différé Twitch, elles sont repérées et peuvent être accélérées ×4.
- Certaines vidéos YouTube interdisent la lecture hors de YouTube : l'appli propose alors de l'ouvrir dans YouTube.
- Si YouTube ou Twitch changent leur lecteur, une mise à jour de l'appli peut être nécessaire.
- Le relais Twitch utilise `yt-dlp` : garde-le à jour (`docker build` à nouveau de temps en temps).

## Licences
- `web/vendor/hls.light.min.js` : hls.js, licence Apache 2.0 (voir `hls.js-LICENSE.txt`).
