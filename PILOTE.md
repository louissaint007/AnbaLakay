# AnbaLakay : première commande pilote

**Objectif :** trois commandes payées et remises chez un même partenaire, sur une seule offre vérifiée. Les exemples de la boutique ne constituent pas des offres.

## Avant les ventes

- Convenir avec une imprimerie du produit, du minimum, du tarif partenaire, du délai, du lieu de retrait et des conditions en cas de défaut ou de retard.
- Calculer la marge par commande : prix facturé moins fabrication, emballage, remise ou livraison et frais de paiement effectivement supportés. Définir qui encaisse et comment la part AnbaLakay est reversée. Ne pas afficher une promesse de paiement en ligne ou une date non confirmée.
- Créer et activer le partenaire dans **Gestion**, associer son compte, puis publier une seule offre réelle (pas un exemple) avec le prix et le minimum validés.
- Sur un Android, suivre **Boutique → Ma sélection → Demander un devis → Connexion → Envoyer ma demande**. Confirmer que le bon article, la quantité et la zone sont repris. Si le lien de connexion ouvre un autre onglet, revenir à l’onglet de départ pour retrouver la sélection ; le brouillon détaillé n’est pas partagé entre onglets.

## Pour chaque commande

1. Dans **Gestion**, consulter la demande et transmettre un devis confirmé par le partenaire.
2. Côté client, accepter le devis. Dans **Gestion**, vérifier la commande, l’attribuer à l’imprimerie et préciser le point de retrait ou l’adresse de remise.
3. Côté partenaire, confirmer que la commande est visible. L’imprimerie consulte le statut, mais seule l’administration le met à jour. Dans **Gestion**, suivre **En préparation → Prêt → Remis** à partir des confirmations du partenaire.
4. Le paiement en ligne reste en **mode test**. Si le client paie directement au partenaire, noter le montant réellement reçu, le reçu et la part AnbaLakay dans un registre privé. Ne pas assimiler la simulation ou le statut « Remis » à un règlement reçu.
5. À l’issue des trois commandes, vérifier le respect des délais, les remises effectives et la marge réelle avant d’ajouter un second service.

## Vérification sans données réelles

Exécuter `node test-transactions.cjs`, `node test-checkout-sandbox.cjs` et `node test-reconcile-sandbox.cjs`. Ces suites remplacent les appels réseau par des réponses fictives.

Avec Playwright et Chromium installés, lancer `node tests/quote-browser.cjs` (ou définir `CHROMIUM_PATH` pour une installation existante). Pour le parcours client, gestion et partenaire, lancer aussi `node tests/fulfillment-browser.cjs`. Les tests utilisent des fenêtres de 390 px et interceptent les appels de données ainsi que le module de connexion. Rien n’est envoyé à la production.

Avec `@electric-sql/pglite` installé, exécuter aussi `node tests/fulfillment-db.cjs`. Le test applique les scripts de commande sur un PostgreSQL en mémoire et vérifie les droits et transitions avec des identités fictives.

Restent à vérifier sur un environnement Supabase de test configuré : authentification par e-mail et chaîne complète avec des comptes séparés branchés au vrai backend. La confirmation du fournisseur reste nécessaire avant le moindre encaissement en ligne.
