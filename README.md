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

## 4. (Facultatif) Twitch en différé avec un serveur en ligne

Pour retrouver la réserve contre les tunnels et l'accélération des pubs sur Twitch, il faut un petit serveur en ligne qui enregistre le live.

> YouTube n'est pas concerné : YouTube bloque les serveurs loués. Twitch, en général, ne les bloque pas.

### Ce qu'il faut
- Un serveur Linux (VPS), par exemple Hetzner, à partir d'environ 7 € par mois.
- Une adresse en **https** pour le serveur, parce que GitHub Pages est en https et le navigateur refuse de mélanger les deux. Le plus simple : un nom de domaine (environ 10 € par an) ou un sous-domaine gratuit (DuckDNS), avec **Caddy**, qui crée le certificat https tout seul.

### Installation (sur le serveur, en ligne de commande)
```bash
# 1. Docker et Caddy
sudo apt update && sudo apt install -y docker.io caddy

# 2. Le relais (envoie le dossier server/ sur le serveur, puis dans ce dossier) :
sudo docker build -t relais240 .
sudo docker run -d --restart unless-stopped -p 127.0.0.1:8000:8000 \
  -e ALLOWED_ORIGINS="https://ton-pseudo.github.io" relais240

# 3. https automatique avec Caddy (remplace par ton domaine)
echo 'relais.mondomaine.fr {
  reverse_proxy 127.0.0.1:8000
}' | sudo tee /etc/caddy/Caddyfile
sudo systemctl restart caddy
```

### Dans l'appli
**Données** → **Twitch en différé** → adresse du serveur : `https://relais.mondomaine.fr`, puis choisis le retard (1, 3, 5 ou 10 min).

Ensuite, un lien de chaîne Twitch passe automatiquement par le serveur. L'appli affiche « Préparation du retard » le temps de constituer la réserve. Le bouton **Démarrer maintenant** permet de commencer sans attendre.

### Réglages du serveur (variables d'environnement)
| Variable | Par défaut | Rôle |
|---|---|---|
| `ALLOWED_ORIGINS` | `*` | Adresse de ton appli (GitHub Pages), pour que seuls tes visiteurs puissent l'utiliser |
| `KEEP_SECONDS` | `900` | Réserve maximale gardée par chaîne (15 min) |
| `IDLE_STOP` | `300` | Arrêt de l'enregistrement 5 min après le dernier spectateur |
| `MAX_RECORDERS` | `20` | Nombre de chaînes enregistrées en même temps |

Un seul enregistrement par chaîne est partagé par tous les spectateurs, ce qui économise le serveur.

---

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
