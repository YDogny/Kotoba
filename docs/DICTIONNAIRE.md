# Dictionnaire

Les fichiers de `db/data/` sont déjà prêts : cette procédure ne sert qu'à mettre le dictionnaire à jour.

**Fréquence :** la [licence de l'EDRDG](https://www.edrdg.org/edrdg/licence.html) impose une mise à jour régulière. Tant que Kotoba est utilisé, refaire cette procédure une fois par mois.

Version actuelle : jmdict-simplified `3.6.2+20261208010459`, JMdict du 7 décembre 2026.

## Mettre à jour les fichiers

1. Télécharger `jmdict-eng-….json.tgz` et `jmdict-fre-….json.tgz` d'une même version sur la [page des versions](https://github.com/scriptin/jmdict-simplified/releases).
2. Extraire les deux fichiers JSON dans un dossier hors du dépôt, sous les noms `eng.json` et `fre.json`.
3. Depuis la racine du dépôt, dans PowerShell, en remplaçant `C:\chemin\jmdict` :

   ```powershell
   docker run --rm -v "${PWD}:/work" -v "C:\chemin\jmdict:/jmdict:ro" -w /work node:24-alpine node scripts/prepare-dictionary.mjs /jmdict/eng.json /jmdict/fre.json db/data
   ```

4. Indiquer la nouvelle version dans ce document.

L'import n'a lieu qu'à la création d'une base vide. Une base existante garde donc son ancien dictionnaire.

## Ce que fait la préparation

- Elle réunit les sens français puis anglais de chaque mot, sans les doublons.
- Elle place l'écriture principale en premier : le kanji, ou le kana pour les mots qui s'écrivent habituellement ainsi.
- Elle calcule le texte de recherche avec la même fonction que l'API (`api/src/text.js`). Si cette fonction change, il faut régénérer les fichiers.

Les licences sont décrites dans [db/data/LICENCE.md](../db/data/LICENCE.md).
