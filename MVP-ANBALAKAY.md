# AnbaLakay : candidat MVP impression et retrait
## Contrôles pour la recette
- Studio : depuis Administration, ouvrir Studio d’accueil. Ajouter un bloc avec un bouton vers le catalogue, le déplacer puis vérifier l’aperçu téléphone, tablette et ordinateur. Enregistrer le brouillon : la boutique publique ne change pas. Publier en recette et recharger l’accueil : le bloc apparaît. Le masquer et republier : il disparaît. Un compte client ne peut pas lire ni modifier le brouillon.
- Offre : depuis Espace entreprise, proposer une impression avec fichier PNG et zone personnalisée. Dans Gestion, vérifier les dimensions et les consignes puis approuver. Depuis le catalogue, ouvrir l’offre, vérifier l’aperçu, essayer un fichier non autorisé puis un fichier valide. La demande conserve une copie des exigences approuvées. Cette fiche générique conserve le panier et le parcours de demande existant ; ce n’est pas un encaissement direct.
- Affectation : dans Administration → Zones et livraison, enregistrer les ateliers actifs capables de produire l’A4 au même prix. Classer les ateliers du plus proche au plus éloigné de chaque zone. Vérifier en recette que le premier reçoit les commandes et que le suivant les reçoit si le premier refuse avec un motif. Sans atelier éligible, ne pas ouvrir la zone au public. Ce classement est configuré par zone, pas calculé au mètre près pour chaque adresse.
- Retrait : dans deux profils navigateur distincts, ouvrir une commande A4 payée de recette. Côté atelier, créer le point de retrait et marquer prête. Vérifier l’adresse et le badge dans l’espace client. Scanner le QR du point dans un compte sans commande : aucune commande ne doit apparaître. Refaire avec le bon compte, signaler l’arrivée, puis vérifier le badge côté atelier. « J’ai remis » et « J’ai reçu » sont deux actions distinctes ; seul leur cumul clôt le retrait. Les indicateurs dans l’application ne sont pas des notifications Android en arrière-plan.

## Vérifications reproductibles
Avec les dépendances de test `@electric-sql/pglite`, `playwright`, `pngjs` et `jsqr` disponibles :
```sh
node tests/print-offer-spec.cjs
node tests/print-offer-db.cjs
node tests/pickup-handoff-db.cjs
node tests/a4-direct-orders-db.cjs --browser
```
Choisir au besoin le navigateur via `ANBA_CHROMIUM=/chemin/vers/chromium`. Le dernier test utilise Chromium, la base de recette en mémoire, un fichier synthétique et une confirmation de paiement injectée exclusivement dans la base isolée. Il décode l’image QR générée et exécute les deux confirmations avec les vrais RPC sur cette base. Il ne valide aucun débit ni transfert.

## Avant la mise en service
- Appliquer et tester les trois migrations datées du 16 décembre sur une base de recette séparée, puis déployer leurs pages correspondantes. Aucun changement à la configuration du paiement pilote, aucun mouvement d’argent. Les sections existantes servent de défaut si aucun brouillon n’a été publié.
- Faire valider la recette manuelle Android : ouverture de l’application, connexion, reprise après paiement externe via lien vérifié, QR avec caméra réelle et retours système, et lecture d’un nouvel accueil publié sans réinstallation. Aucun bundle Android signé n’est livré par cette branche web.
- Confirmer l’arrivée d’un retrait réel et l’accès Treasury, préparer un encaissement général au montant serveur et vérifier le retour + la confirmation serveur avec les droits et paramètres approuvés. Le seul encaissement live testé à ce stade reste l’A4 pilote de 25 HTG. Ne pas activer les versements automatiques ni annoncer une ouverture publique des commandes avant recette financière.
- Événementiel, services web, gâteaux, locations et livraison ne sont pas ouverts par cette version.
