# Direction d’interface AnbaLakay

L’accueil et son visuel existants sont la référence : fond clair, espace, texte presque noir, bleu pour l’action principale. Le rouge de marque est réservé à MonCash. Utiliser des libellés qui prédisent l’action suivante : commander, préparer, payer ou vérifier.

- Catalogue et panier : chaque fiche annonce l’état de l’offre. Un modèle indicatif ne se transforme jamais en commande payable. Le panier présente le sous-total et ce qui peut encore changer, notamment la livraison. Les contrôles de paiement de développement dans le panier restent limités aux hôtes locaux.
- Impression : montrer le format, la quantité, le fichier et le montant avant confirmation. L’acceptation d’une commande n’est pas un paiement. La caisse AnbaLakay ne demande jamais un PIN ni un code SMS MonCash.
- Paiement : une seule action principale, sur un montant confirmé côté serveur. Le prestataire ouvre dans un autre onglet ; AnbaLakay distingue en attente, payé et non confirmé. Ne jamais encourager une deuxième tentative pendant une confirmation en cours.
- Comptes et gestion : les états et prochaines actions sont visibles. Les anciennes demandes restent distinctes des commandes. Les rôles et accès ne changent pas avec le style.
- Vérifier visuellement mobile et ordinateur, contrôles au clavier, absence de débordement, textes longs et état vide. Couvrir le parcours dans les fixtures Chromium et utiliser des données fictives pour toute recette du paiement.

Références : [Recherche UX checkout Baymard](https://baymard.com/research-articles/current-state-of-checkout-ux) et [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Ces règles ne constituent pas une mesure du taux de conversion d’AnbaLakay.

Tests : depuis la racine, installer Playwright et PGlite dans un environnement de développement, puis exécuter `node tests/a4-storefront-design.cjs`, `node tests/account-design.cjs`, `node tests/console-design.cjs`, `node tests/a4-moncash-catalogue.cjs` et `node tests/a4-direct-orders-db.cjs --browser`. Utiliser Chrome/Edge installé. Les fixtures ne déclenchent aucun débit.
