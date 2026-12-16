# Spécifications de Kotoba

Ce document décrit le comportement attendu. Les tests automatisés en découlent et citent les identifiants ci-dessous (`TRAD-01`, `CLAS-03`…). Si un test échoue, on corrige le code. Le résultat attendu ne change que si la spécification change d'abord.

L'architecture et le modèle de données sont décrits dans [ARCHITECTURE.md](ARCHITECTURE.md).

## Périmètre

Inclus : traduire un mot entre le français et le japonais, conserver des mots dans un classeur personnel et les réviser avec des flashcards.

Exclus : quiz, répétition espacée, traduction de phrases, publication sur les boutiques d'extensions.

## Traduction

La recherche fonctionne sans compte.

| Id | Comportement attendu |
|---|---|
| TRAD-01 | Un texte contenant au moins un kana ou un kanji est traité comme du japonais. Tout autre texte est traité comme du français, et comme du rōmaji s’il peut l’être (TRAD-09). |
| TRAD-02 | Chaque résultat contient l'écriture principale, les autres écritures, les lectures en kana et en rōmaji, la nature grammaticale et les significations. |
| TRAD-03 | Une recherche japonaise trouve un mot par son écriture en kanji ou par sa lecture en kana. |
| TRAD-04 | Une recherche française ignore la casse, les accents et les espaces superflus : « ÉCOLE » et « ecole » donnent les mêmes résultats. |
| TRAD-05 | Les correspondances exactes passent avant les correspondances de début de texte, puis les mots courants passent avant les mots rares. À égalité, un sens sans précision passe avant un sens précisé : « souris » avant « souris (d’ordinateur) ». |
| TRAD-06 | Une recherche renvoie au plus 20 résultats. |
| TRAD-07 | Une recherche vide ou de plus de 100 caractères est refusée (400). |
| TRAD-08 | Une recherche sans résultat renvoie une liste vide, pas une erreur. |
| TRAD-09 | Une recherche en rōmaji trouve les mots dont c’est la lecture exacte : « neko » donne 猫. Le mot français exact passe en premier, puis les lectures en rōmaji, puis les débuts de texte français : « ame » donne « âme », puis 雨, puis « amener ». |
| TRAD-10 | La fenêtre affiche d’abord 5 résultats. Un bouton affiche les suivants. |
| TRAD-11 | `Alt+K` ouvre la fenêtre de traduction. Le raccourci est modifiable dans le navigateur. |
| TRAD-12 | Un clic droit sur un texte sélectionné permet de le chercher dans Kotoba, dans la limite de 100 caractères. L’extension ne lit pas le contenu des pages. |

### Rōmaji

| Id | Comportement attendu |
|---|---|
| ROM-01 | Les lectures sont transcrites en Hepburn. Les voyelles longues suivent les kana (がっこう : « gakkou ») et seul ー devient un accent (コーヒー : « kōhī »). Les phrases d’exemple ne sont pas transcrites. |
| ROM-02 | La saisie accepte le rōmaji affiché, ainsi que « tōkyō », « tôkyô » et « koohii ». La casse et les espaces sont ignorés. |

### Traduction indirecte

| Id | Comportement attendu |
|---|---|
| IND-01 | Japonais → français : si le mot a une traduction française dans le dictionnaire, elle est utilisée et l'origine est `direct`. |
| IND-02 | Japonais → français : sinon, les sens anglais sont traduits en français. L'origine est `indirect` et les sens anglais restent affichés. |
| IND-03 | Français → japonais : si la recherche directe ne donne rien, le mot est traduit en anglais puis cherché dans les sens anglais. L'origine est `indirect`. |
| IND-04 | L'extension affiche « Traduction indirecte (via l'anglais) » pour tout résultat d'origine `indirect`. |
| IND-05 | Si le service de traduction ne répond pas, la recherche japonaise renvoie les sens anglais avec l'origine `english`. La recherche française renvoie une liste vide et signale l'indisponibilité. |

### Exemples

| Id | Comportement attendu |
|---|---|
| EX-01 | Les exemples associent une phrase japonaise à sa traduction française, avec au plus 2 exemples par mot. Ils sont repliés par défaut. |
| EX-05 | Chaque exemple cite les auteurs de la phrase et de sa traduction, quand Tatoeba les indique. Seules les phrases sous licence CC BY 2.0 FR ou CC0 1.0 sont retenues. |
| EX-02 | Les traductions directes passent avant les traductions indirectes de Tatoeba. |
| EX-04 | Les exemples d’un mot déjà consulté ne sont pas redemandés à Tatoeba, qui répond souvent en plusieurs secondes. Un échec n’est pas mémorisé. |
| EX-03 | Si Tatoeba ne répond pas, la liste est vide et l'indisponibilité est signalée. Le résultat de la recherche reste affiché. |

## Comptes

| Id | Comportement attendu |
|---|---|
| AUTH-01 | L'inscription demande une adresse e-mail valide et un mot de passe de 12 à 128 caractères. Les comptes plus anciens, avec 8 caractères ou plus, peuvent toujours se connecter. |
| AUTH-02 | Deux comptes ne peuvent pas avoir la même adresse, même avec une casse différente (409). |
| AUTH-03 | Le mot de passe et le jeton de session ne sont jamais stockés en clair. |
| AUTH-04 | Un échec de connexion renvoie le même message que l'adresse existe ou non (401). |
| AUTH-05 | Une session expire au bout de 7 jours. La déconnexion l'invalide immédiatement. |
| AUTH-06 | Toutes les routes du classeur exigent une session valide (401). |
| AUTH-07 | Un utilisateur peut supprimer son compte en confirmant son mot de passe (403 s’il est incorrect). Ses sessions et son classeur sont supprimés, pas ceux des autres. |
| AUTH-08 | Après 10 échecs en 15 minutes pour une adresse, les essais suivants sont refusés (429) jusqu’à la fin de ce délai, même avec le bon mot de passe. La réponse est la même si l’adresse n’existe pas. |

## Classeur

| Id | Comportement attendu |
|---|---|
| CLAS-01 | Enregistrer un mot conserve sa traduction, l'origine de celle-ci, une note facultative, des étiquettes et les exemples affichés, avec leurs auteurs. |
| CLAS-02 | Cet enregistrement est atomique : si une seule écriture échoue, rien n'est conservé. |
| CLAS-03 | Un mot ne peut figurer qu'une fois dans le classeur d'un utilisateur (409). |
| CLAS-04 | La liste affiche d'abord les mots ajoutés le plus récemment. |
| CLAS-05 | La recherche dans le classeur porte sur l'écriture, la lecture, la traduction et la note. Le début d'une lecture peut aussi être saisi en rōmaji. |
| CLAS-06 | La liste peut être filtrée par étiquette, en combinaison avec la recherche. |
| CLAS-07 | La traduction, la note et les étiquettes sont modifiables. Une modification partielle laisse les autres champs intacts. |
| CLAS-08 | Supprimer un mot supprime aussi ses exemples et ses liens avec les étiquettes. |
| CLAS-09 | Un utilisateur ne peut ni lire, ni modifier, ni supprimer un mot d'un autre utilisateur (404). |
| CLAS-10 | Une étiquette qui n'est plus utilisée disparaît de la liste des étiquettes. |
| CLAS-11 | Le classeur entier s’exporte en CSV, même si un filtre est actif. Un texte qu’Excel lirait comme une formule est neutralisé. Les exemples ne sont pas exportés. |
| CLAS-12 | Le classeur est un onglet de la fenêtre de l'extension. Passer d'un onglet à l'autre conserve les résultats de la traduction. « Compte » prend la place de l'onglet affiché, qui revient tel quel à la fermeture. |
| CLAS-13 | Supprimer un mot demande une confirmation, affichée sous le mot. |
| CLAS-14 | Le classeur s'affiche par pages de 10, 20, 50 ou 100 mots. Ce choix est gardé dans le navigateur. Le total tient compte des filtres, et une page qui n'existe plus est ramenée à la dernière. |

Limites de saisie : traduction de 1 à 500 caractères, note jusqu'à 2 000, au plus 10 étiquettes de 1 à 30 caractères.

## Révision

Des flashcards, dans un troisième onglet. Elles portent sur les mots du classeur et demandent donc un compte.

| Id | Comportement attendu |
|---|---|
| REV-01 | Une session tire au hasard au plus 20 mots différents, dans tout le classeur ou dans une étiquette. |
| REV-02 | « Mots à revoir seulement » limite le tirage aux mots dont la dernière réponse est « À revoir ». Ce choix se combine avec l'étiquette. |
| REV-03 | Le sens est au choix : japonais → français ou français → japonais. Le recto montre seulement l'écriture ou la traduction. Le verso montre l'écriture, la lecture, la traduction et son origine, la note et les exemples. |
| REV-04 | « Je savais » ou « À revoir » est enregistré dès la réponse : nombre de réussites, nombre d'échecs et dernière réponse. Modifier le mot ne remet pas ces résultats à zéro. |
| REV-05 | À la fin, la fenêtre affiche le score et propose une nouvelle session ou, s'il y en a, de revoir les mots ratés. |
| REV-06 | Un utilisateur ne peut ni tirer ni noter un mot d'un autre utilisateur (404). |
| REV-07 | Changer d'onglet conserve la session en cours. Se déconnecter l'efface. |
| REV-08 | Si le serveur ne répond pas, la carte reste affichée pour réessayer. Un mot supprimé entre-temps est passé sans être compté. |

## Sécurité et intégrité


| Id | Comportement attendu |
|---|---|
| SEC-01 | Le compte PostgreSQL de l'API peut lire le dictionnaire, mais ni le modifier ni changer la structure de la base. |
| SEC-02 | Une donnée invalide est refusée par l'API (400) et la base reste inchangée. |
| SEC-03 | Une tentative d'injection SQL est traitée comme un simple texte. |
| SEC-04 | PostgreSQL refuse lui-même un doublon dans un classeur, un mot sans utilisateur et l'association d'un mot à l'étiquette d'un autre utilisateur. |
| SEC-05 | Les données survivent à la suppression et à la recréation du conteneur PostgreSQL. |
| SEC-06 | Aucun secret n'est présent dans le dépôt ni dans l'extension. |

## Performances

Mesurées avec 20 millions de lignes, voir [PERFORMANCES.md](PERFORMANCES.md).

| Id | Comportement attendu |
|---|---|
| PERF-01 | Ouvrir une page d'un classeur de 20 000 mots prend moins de 100 ms côté serveur. |
| PERF-02 | Chercher ou filtrer dans ce classeur prend environ 200 ms au plus dans 95 % des cas. |
| PERF-03 | Un texte déjà traduit par LibreTranslate n'est pas redemandé tant que l'API tourne, dans la limite de 5 000 textes. |

## Mentions légales

| Id | Comportement attendu |
|---|---|
| LEG-01 | Chaque écran cite JMdict et Tatoeba, et mène à la page « Sources et confidentialité » : licences, données enregistrées, durée et droits. |

## Limites connues

- Fermer la fenêtre interrompt la session de révision. Les réponses déjà données sont conservées.
- Le blocage des mots de passe est en mémoire : il est levé si l'API redémarre.
- En rōmaji, il faut la lecture complète, voyelles longues comprises : « toukyou » ou « tōkyō », pas « tokyo ». Le classeur accepte le début du mot.
- Un mot français absent du dictionnaire mais identique à un rōmaji est lu comme du japonais : « minou » donne 未納 (impayé).
- Les lectures qui mêlent hiragana et katakana (サボる) ne se trouvent pas en rōmaji.
- Les formes conjuguées (食べました) ne sont pas ramenées à leur forme du dictionnaire (食べる).
- JMdict ne fournit pas de fréquence précise : à égalité, un mot moins usuel peut passer devant. « manger » affiche 召し上がる (soutenu) avant 食べる.
- Le dictionnaire regroupe parfois plusieurs sens français en un seul.
- Une traduction indirecte porte sur des mots isolés : elle peut se tromper de sens.
