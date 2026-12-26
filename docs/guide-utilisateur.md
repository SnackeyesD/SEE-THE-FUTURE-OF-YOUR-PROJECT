# Guide utilisateur — See The Future

**Français** · [English](user-guide.en.md)

> Version `3.0.0` (provisoire). Deux pages suffisent pour un premier résultat.

## 1. Installer et démarrer

1. Installez l'application : voir [Installer See The Future](installation.md).
2. Ouvrez See The Future. L'application démarre son moteur local ; aucun compte
   n'est demandé.
3. Si le bandeau indique « Sidecar arrêté », ouvrez **Réglages** et cliquez sur
   **Redémarrer**. Le diagnostic local peut aider le support.

L'application fonctionne sans réseau. Un fournisseur d'IA n'est nécessaire que
pour l'explication en langage naturel. La langue est celle du système ; elle se change
dans **Réglages**, sans redémarrer.

## 2. Obtenir un premier résultat en moins de deux minutes

1. **Projets** → carte **Partir d'un projet d'exemple** →
   `retail-depot-brazzaville`.
2. Suivez le parcours guidé, ou ignorez-le : il ne bloque aucune action.
3. Ouvrez **Hypothèses** et vérifiez les valeurs marquées « estimation ».
4. Ouvrez **Simulation**, laissez la qualité **finale** (5 000 runs) et lancez
   le calcul. Un run final est conservé ; un brouillon ne l'est jamais.
5. Ouvrez **Résultats** : P10/P50/P90, probabilité de perte, point mort et
   sensibilité viennent du moteur, jamais du texte.

Un exemple importé est écrit dans la langue choisie à ce moment-là. Il vous appartient
ensuite : changer la langue de l'application ne le traduit plus.

## 3. Comprendre les chiffres

- **P10–P90** : 80 % des tirages sont dans cette fourchette ; ce n'est pas une
  garantie.
- **Probabilité de perte** : part des runs où le profit cumulé est négatif.
- **Sensibilité** : une contribution élevée indique une hypothèse qui déplace
  le résultat, pas une hypothèse certaine.
- **Graine et version moteur** : deux runs ne se comparent que si ces deux
  valeurs sont identiques.

Le panneau **« D'où vient ce chiffre ? »** montre la provenance et les bornes.
Une valeur absente s'affiche « non disponible », jamais `0`.

### Modèles de calcul

| Modèle | Pour | Ce qui limite les ventes |
|---|---|---|
| **Dépôt de revente** | boutique, négoce, revente en ligne | le stock disponible |
| **Service** | agence, salon, artisan, conseil | la capacité : postes, prestations par jour, jours ouvrés, taux d'occupation |
| **Abonnement** | logiciel en ligne, salle de sport, newsletter payante | le nombre de clients : arrivées, départs, maximum facultatif |
| **Production et restauration** | café, food truck, marque artisanale, atelier | la demande, la capacité et les matières disponibles, pertes déduites |

Ces options existent pour tous les modèles (**Afficher les options**) :

- **Investissement de départ** : il sort de la trésorerie le premier mois et se
  répartit dans le profit sur sa durée d'amortissement. La trésorerie initiale est
  donc le montant **avant** cet achat.
- **Démarrage progressif** : part de la demande atteinte le premier mois, et mois où
  elle atteint 100 %.
- **Emprunt** : montant, taux annuel et durée. Il est reçu le premier mois et remboursé
  par mensualités égales. Les intérêts pèsent sur le profit ; le capital ne touche que
  la trésorerie.
- **Ventes payées en retard** : part des ventes et délai en mois (`1,5` pour 45 jours
  environ). Le profit ne change pas, l'argent arrive plus tard.
- **Ventes jamais payées** : à ne pas confondre avec les retards ; elles réduisent le
  profit et la trésorerie.
- **Délai accordé par les fournisseurs** : vos achats sont payés plus tard.

**Rentable, mais à court d'argent** : cette alerte apparaît dans **Résultats** quand le
profit médian est positif mais que la trésorerie passe sous zéro dans plus de 30 % des
simulations. Elle indique le financement à prévoir.

**Lire un modèle Production** : la part perdue s'écrit comme une fraction (`0,06` pour
6 %). Une unité perdue ou invendue coûte ses matières sans rien rapporter. Ce qui est
fabriqué est vendu dans le mois : il n'y a pas de stock de produits finis.

**Lire un modèle Abonnement** :

- le **taux de départ** est mensuel et s'écrit comme une fraction : `0,05` pour 5 % des
  clients par mois. L'app vous alerte au-delà de `0,15` ;
- un nouveau client coûte une acquisition, puis paie dès son premier mois ;
- le **seuil de rentabilité** est le nombre de clients actifs à garder ; il compte le
  remplacement des départs ;
- sans aucun départ, la durée d'un abonnement est « non disponible ».

**Choisir un modèle** : dans **Hypothèses**, répondez à trois questions, ou cliquez sur
**Demander à l'IA** si une IA est configurée pour le rôle modélisateur. Chaque modèle
affiche sa limite, et l'app peut répondre qu'aucun ne convient. Vous décidez toujours.

**Changer de modèle** crée une nouvelle branche : votre scénario actuel et ses résultats
ne changent pas. Les hypothèses qui ont le même sens sont reprises, les autres sont à
remplir. Quand un agent IA propose un modèle, vous pouvez en choisir un autre dans la
fenêtre de validation : rien n'est écrit et l'agent refait sa proposition.

## 4. Explorer sans casser la référence

- **Cockpit** : modifiez les hypothèses au curseur ; les drafts sont réactifs,
  le bouton **Calculer en final** fige un run comparable.
- **Événements** : activez un choc, choisissez le mois de début et la durée.
  Un événement désactivé ne consomme aucun tirage.
- **Branches** : dupliquez un scénario pour tester une variante. Les résultats
  ne sont pas annulables ; *undo* restaure les entrées et invalide le run.
- **Versions** : nommez un état pour le retrouver, puis restaurez-le sans
  supprimer l'historique.

## 5. Exporter un dossier

Dans **Résultats** :

- **Exporter le dossier** produit un Markdown ;
- **Exporter en PDF** produit le même contenu, paginé, hors ligne ;
- **Exporter en Excel** produit un classeur : résumé, hypothèses, trésorerie mois par mois,
  événements et provenance. Il contient les chiffres du moteur, sans formule : modifier une
  cellule ne relance pas la simulation ;
- **Exporter en PowerPoint** produit un pitch de dix diapositives au plus, tirées du brief,
  du run et des avis simulés. Une diapositive sans donnée est omise. Un texte trop long est
  coupé, et repris en entier dans les notes de l'orateur.

Si vous avez modifié le scénario depuis le run, le dossier omet les hypothèses et le dit :
relancez une simulation pour les retrouver.

Le dossier contient les hypothèses, les résultats, les branches, la
méthodologie, la traçabilité et l'avertissement de transparence. Il ne contient
ni clé, ni chemin local, ni donnée personnelle.

## 6. Fournisseur d'IA (facultatif)

1. **Réglages** → **Fournisseurs** → ajoutez un profil.
2. La clé est stockée dans le trousseau du système, jamais dans la base.
3. Choisissez le rôle et testez la connexion.
4. L'explication générée est vérifiée numériquement. En cas d'échec, un repli
   déterministe est affiché.

Sans fournisseur, tout le reste fonctionne : brief, simulation, résultats,
exports et explication déterministe.

### Cloudflare Workers AI

1. Dans le tableau de bord Cloudflare : **AI** → **Workers AI** → **Use REST API**.
   Créez un token « Workers AI » et copiez l'**Account ID**. Un token
   personnalisé doit avoir les permissions `Workers AI - Read` et
   `Workers AI - Edit`.
2. Dans l'application, choisissez **Cloudflare Workers AI**, collez l'Account ID
   et le token (rangé dans le trousseau).
3. **Tester** liste les modèles du catalogue Cloudflare qui savent appeler des
   outils, en commençant par ceux vérifiés avec l'agent :
   `llama-4-scout` (par défaut, le plus rapide), `gpt-oss-120b` (qualité) et
   `gpt-oss-20b` (le moins cher).

Cloudflare offre un quota gratuit quotidien (remis à zéro à 00:00 UTC) ;
au-delà, l'offre Workers Paid est nécessaire. Cloudflare retire régulièrement
des modèles : si un modèle disparaît, l'application le signale et vous en
choisissez un autre dans les réglages.

### Connecter un agent IA (Claude, Codex…)

Un agent que vous utilisez déjà peut lire vos projets, lancer des simulations
et proposer des changements. Les chiffres viennent toujours du moteur local.

1. **Réglages** → **Agents externes** → **Activer les agents externes**
   (désactivé par défaut ; aucun port réseau n'est ouvert).
2. **Claude Desktop** (macOS, Windows) : **Installer dans Claude Desktop**
   crée un paquet `.mcpb` sur votre machine et l'ouvre ; confirmez dans
   Claude Desktop. Pour les autres agents, copiez la ligne affichée : commande Claude Code,
   `config.toml` de Codex, ou configuration JSON (Claude Desktop, Gemini CLI,
   Cursor). Elle ne contient aucun secret.
3. Demandez par exemple à l'agent : « liste mes projets », puis « donne-moi
   les P10/P50/P90 du dernier run ». Tant qu'un agent est connecté, l'en-tête
   affiche « Un agent consulte vos projets ».
4. Quand l'agent propose une modification, une fenêtre s'ouvre dans un coin de
   l'application avec le détail des changements. **Accepter** crée une branche
   « proposée par … » sans toucher à votre branche courante ; **Refuser** ou
   l'absence de réponse en 2 minutes n'écrit rien.
   Pour éviter une fenêtre à chaque étape, cochez **Autoriser ce parcours pendant
   1 h** avant d'accepter : l'agent peut alors faire 20 autres propositions sur ce
   projet. Un bandeau le rappelle, avec un bouton **Arrêter**. Créer un projet,
   exporter et modifier un brief que vous avez validé restent à valider.
5. **Partir d'une idée** : « crée un projet de dépôt de boissons à Abidjan et
   aide-moi à le décrire ». Vous validez la création, puis le brief, enregistré
   en **brouillon** ; vous seul le validez dans l'écran Brief. Une saisie en
   cours n'est jamais remplacée.
   Il peut ensuite proposer les premières hypothèses. La fenêtre les montre toutes et
   signale celles qui sont une **estimation de l'agent**, sans source : vérifiez-les
   avant de vous fier aux résultats. Dans Claude Code, les commandes
   `/mcp__see-the-future__interviewer`, `…__modeler` et `…__narrator` lancent chaque étape.
6. **Entendre des objections** : « joue le client, le banquier et le concurrent de mon
   projet ». Vous validez les avis avant leur enregistrement ; ils apparaissent dans
   l'écran Résultats et dans le dossier avec la mention « simulé ». Ce ne sont ni une étude
   de marché ni l'accord d'une banque : vérifiez-les sur le terrain. Aucune hypothèse ne
   change, et vous pouvez supprimer un avis.

Le même écran règle chaque outil (Autoriser, Demander, Refuser), liste les
autorisations permanentes, affiche le journal des 100 derniers appels (sans
leur contenu) et coupe tous les agents d'un clic avec **Révoquer l'accès**.
Un agent envoie ce qu'il lit à **son** fournisseur d'IA, hors du contrôle de
l'application.

**Commande `see` (agents avec terminal).** Une fois les agents activés,
**Installer la commande see** crée un lien dans `~/.local/bin` (macOS, Linux)
ou `%LOCALAPPDATA%\SeeTheFuture\bin` (Windows), sans droits administrateur ;
ajoutez ce dossier au `PATH` si l'écran le demande. `see help` liste les
commandes, en anglais (`see projects list`, `see results <projet>`, `see compare …`). Le
Skill affiché en dessous se copie dans le dossier de Skills de votre agent pour
qu'il sache quand et comment s'en servir. Mêmes outils, mêmes permissions et
même journal que le serveur MCP.

**Graphiques dans la conversation.** Les agents compatibles MCP Apps
(Claude Desktop, par exemple) affichent sous les résultats d'un run
l'éventail P10–P90 de trésorerie et les indicateurs clés, avec la graine. La
vue est fournie par l'application, n'accède à aucun réseau et ne calcule rien :
ce sont les chiffres du moteur, identiques au cockpit.

## 7. Données, diagnostic et support

- Les projets, runs et versions restent sur votre machine.
- **Réglages** → **Exporter le diagnostic** produit un JSON local nettoyé
  (clés, chemins, courriels et noms de projets masqués), avec les dernières
  lignes du journal technique.
- Un **journal technique** local (`desktop.log`, 2 Mo maximum plus une archive)
  consigne démarrages, arrêts et erreurs du moteur, sans contenu de projet.
  Son emplacement est indiqué dans la politique de confidentialité.
- Le **journal local des erreurs** est désactivé par défaut. S'il est activé,
  il reste local et limité à dix entrées.
- Aucun envoi automatique n'existe dans cette version.

## 8. En cas de problème

| Symptôme | Action |
|---|---|
| Sidecar arrêté | Un bandeau le signale ; il redémarre seul. Sinon « Redémarrer le moteur », puis exporter le diagnostic |
| Résultat absent | Vérifier qu'un run **final** terminé existe |
| Export refusé | Le run doit être final, terminé et avoir un résultat détaillé |
| Chiffres différents | Vérifier graine et version moteur avant de comparer |
| Fournisseur en échec | Tester la connexion, vérifier la clé dans le trousseau |
| Quota gratuit épuisé (Cloudflare) | Attendre 00:00 UTC, passer à Workers Paid ou changer de fournisseur |
| L'agent ne se connecte pas | Ouvrir l'application et activer Réglages → Agents externes ; recopier la ligne de configuration après une mise à jour |

Les limites connues et les nouveautés sont listées dans `CHANGELOG.md`.
