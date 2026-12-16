# Kotoba

Extension de navigateur pour traduire des mots entre le français et le japonais, garder ceux que l'on veut retenir dans un classeur personnel et les réviser.

- **Traduction :** écriture, lecture en kana et en rōmaji, significations et phrases d'exemple.
- **Classeur :** enregistrement avec note et étiquettes, recherche, filtre, modification, suppression et export CSV.
- **Révision :** flashcards sur tout le classeur ou une étiquette, dans les deux sens, avec reprise des mots ratés.

L'extension fonctionne dans Firefox, Edge et Chrome. Elle s'appuie sur une API et une base PostgreSQL lancées sur votre machine.

## Prérequis

À installer :

- **[Docker Desktop](https://www.docker.com/products/docker-desktop/)**. Sous Windows, garder l'option WSL 2 proposée à l'installation et redémarrer si c'est demandé.
- **Firefox 128, Edge 123 ou Chrome 123**, au minimum.

À prévoir :

- environ 3 Go d'espace disque, en plus de Docker Desktop, et 2 Go de mémoire disponibles ;
- une connexion Internet au premier lancement, puis pour les phrases d'exemple.

Node.js, Python et PostgreSQL ne sont pas à installer : tout s'exécute dans Docker. Git est facultatif.

## Lancer le projet

Les commandes sont données pour PowerShell. Sous macOS ou Linux, remplacer `Copy-Item` par `cp` et `curl.exe` par `curl`.

1. Ouvrir Docker Desktop et attendre qu'il indique que le moteur est démarré.

2. Récupérer le projet :

   - **avec Git :**

     ```powershell
     git clone https://github.com/YDogny/Kotoba.git
     cd Kotoba
     ```

   - **sans Git :** télécharger le [fichier ZIP](https://github.com/YDogny/Kotoba/archive/refs/heads/main.zip), l'extraire, puis ouvrir un terminal dans le dossier qui contient `compose.yaml`.

3. Créer la configuration :

   ```powershell
   Copy-Item .env.example .env
   ```

4. Ouvrir `.env` avec un éditeur de texte et remplacer les deux valeurs par des mots de passe de votre choix, en lettres et chiffres uniquement. Ils protègent la base : vous n'aurez pas à les saisir dans l'extension.

5. Démarrer les services :

   ```powershell
   docker compose up -d --build
   ```

   Le premier lancement télécharge les images et importe le dictionnaire. Sa durée dépend surtout de la connexion. La commande rend la main quand la base est prête.

6. Vérifier que l'API répond `{"status":"ok"}` :

   ```powershell
   curl.exe http://127.0.0.1:3210/health
   ```

Au premier lancement, LibreTranslate télécharge encore ses modèles pendant une à deux minutes. Les traductions directes fonctionnent déjà ; les traductions indirectes arrivent ensuite.

## Installer l'extension

**Firefox**

1. Ouvrir `about:debugging#/runtime/this-firefox`.
2. Cliquer sur « Charger un module complémentaire temporaire… » et choisir `extension/manifest.json`.

Firefox retire les modules temporaires à sa fermeture : il faut alors recharger l'extension et se reconnecter. Le classeur est conservé, car il est enregistré sur le serveur.

**Edge ou Chrome**

1. Ouvrir `edge://extensions` ou `chrome://extensions`.
2. Activer le mode développeur.
3. Cliquer sur « Charger l'extension non empaquetée » et choisir le dossier `extension`.

Edge et Chrome peuvent signaler que `background.scripts` n'est pas pris en charge. C'est normal : cette ligne est destinée à Firefox.

## Utiliser l'extension

- **Raccourci :** `Alt+K` ouvre la fenêtre de traduction.
- **Clic droit :** sélectionner un mot dans une page, puis « Traduire avec Kotoba ».
- **Classeur :** il s'ouvre dans la même fenêtre, avec l'onglet « Classeur ».
- **Révision :** dans l'onglet « Réviser », choisir les mots et le sens, retourner chaque carte, puis répondre « Je savais » ou « À revoir ». « Mots à revoir seulement » reprend ceux que vous avez ratés la dernière fois.

La traduction s'utilise sans compte. Pour enregistrer un mot, créez un compte depuis le bouton « Compte ».

## Lancer les tests

```powershell
docker compose --profile test run --rm --build tests
```

Les tests utilisent une base PostgreSQL distincte et simulent les services externes. Ils ne touchent pas à votre classeur. Après une modification du schéma, recréer d'abord cette base :

```powershell
docker compose --profile test rm -sf db-test
```

Les contrôles manuels du sujet sont dans [docs/RECETTE.md](docs/RECETTE.md).

## Arrêter ou réinitialiser

| Commande | Effet |
|---|---|
| `docker compose down` | Arrête les services. Les données sont conservées. |
| `docker compose down -v` | **Supprime aussi les comptes et les classeurs.** |

Les mots de passe de `.env` et les scripts de `db/init/` ne sont pris en compte qu'à la création de la base. Pour les changer ensuite, il faut réinitialiser.

## Mettre à jour une installation existante

À faire une fois si la base a été créée avant la version 1.5.0. Les comptes et les classeurs sont conservés, et les scripts peuvent être relancés.

```powershell
docker compose up -d db
docker compose exec db sh -c "psql -U postgres kotoba -v ON_ERROR_STOP=1 -f /migrations/1.2.0.sql"
docker compose exec db sh -c "psql -U postgres kotoba -v ON_ERROR_STOP=1 -f /migrations/1.4.0.sql"
docker compose exec db sh -c "psql -U postgres kotoba -v ON_ERROR_STOP=1 -f /migrations/1.5.0.sql"
docker compose up -d --build
```

Recharger ensuite l'extension dans le navigateur.

## En cas de problème

| Problème | Solution |
|---|---|
| `docker` n'est pas reconnu | Installer Docker Desktop, puis ouvrir un nouveau terminal. |
| Erreur de connexion au moteur Docker (`docker daemon`, `pipe`) | Ouvrir Docker Desktop et attendre la fin de son démarrage. |
| Docker Desktop signale un problème de WSL ou de virtualisation | Lancer `wsl --install` dans un terminal administrateur et redémarrer. Si le problème persiste, activer la virtualisation dans le BIOS. |
| « Copier .env.example vers .env » | Faire l'étape 3 depuis le dossier qui contient `compose.yaml`. |
| « Le serveur Kotoba ne répond pas » | Vérifier les services avec `docker compose ps`, puis les journaux avec `docker compose logs api db`. |
| Traduction indirecte indisponible | Attendre la fin du téléchargement, visible dans `docker compose logs translate`. |
| Exemples longs à venir | Tatoeba met souvent plusieurs secondes à répondre. |
| Port 3210 déjà utilisé | Arrêter l'autre programme : l'extension utilise ce port précis. |

## Organisation

| Dossier | Contenu |
|---|---|
| `extension/` | extension, sans étape de compilation |
| `api/` | API Express et tests |
| `db/init/` | compte limité, schéma, droits et import |
| `db/data/` | dictionnaire préparé |
| `scripts/` | préparation du dictionnaire |
| `docs/` | documentation de travail |

Documentation : [spécifications](docs/SPECIFICATIONS.md), [architecture et modèle relationnel](docs/ARCHITECTURE.md), [dictionnaire](docs/DICTIONNAIRE.md), [performances](docs/PERFORMANCES.md), [état du projet](docs/CURRENTS.md).

## Droits et licences

**Code :** © 2026, les auteurs de Kotoba. Tous droits réservés. Le dépôt est public pour être consulté, sans autorisation de réutiliser le code.

**Dictionnaire :** les données gardent leurs propres licences, décrites dans [db/data/LICENCE.md](db/data/LICENCE.md). Les traductions françaises de JMdict ne sont pas couvertes par sa licence libre : il faut l'accord de leurs auteurs pour les redistribuer.

Le détail des sources et de l'usage des données personnelles est dans la page « Sources et confidentialité » de l'extension.

## Crédits

Dictionnaire [JMdict](https://www.edrdg.org/jmdict/j_jmdict.html), propriété de l'[Electronic Dictionary Research and Development Group](https://www.edrdg.org/), utilisé selon [sa licence](https://www.edrdg.org/edrdg/licence.html). Phrases d'exemple de [Tatoeba](https://tatoeba.org). Traductions indirectes par [LibreTranslate](https://libretranslate.com).
