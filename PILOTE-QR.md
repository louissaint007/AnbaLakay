# Pilote AnbaLakay : QR de retrait et carte

Prévisualisation isolée du projet AnbaLakay Sandbox. Ne pas fusionner cette branche en production : elle hérite de la configuration de test, pas de la configuration publique.

## Essai manuel sans argent réel

- Dans **Authentication** du projet Supabase Sandbox, préparer des identités fictives client, Gestion et deux imprimeries avec mot de passe choisi en privé, créées sans envoi d’e-mail. Ajouter l’identité de Gestion dans `anbalakay_admins` ; associer les deux identités d’entreprise à deux imprimeurs de test différents. Aucun mot de passe ni adresse personnelle dans le rapport ou dans le dépôt.
- L’offre est **TEST – Tasse personnalisée fictive**, chez **TEST – Atelier papier fictif**. La carte utilise un point synthétique. Dans Gestion, reprendre exactement `TEST – Point de retrait fictif` pour éviter de diriger un client vers un autre lieu.
- Client : demander un devis avec retrait. Gestion : fixer le prix ; client : accepter. Gestion : attribuer l’imprimeur, activer **Exiger le QR de retrait**, préciser le point de retrait et passer à **En préparation**, puis **Prêt**. Gestion ne peut plus marquer **Remis** à la place du vendeur.
- Sans règlement confirmé, aucun QR n’est délivré. En Sandbox seulement, l’admin DB peut ajouter un enregistrement `anbalakay_checkout_tests` marqué `completed` **pour la commande fictive uniquement** sans appeler Tranzak. Le QR porte **TEST – aucun encaissement** ; l’état du paiement reste non payé.
- Le client affiche son QR. L’imprimeur attribué le photographie dans son espace. Le QR est une preuve opaque, pas un lien. Vérifier qu’un autre imprimeur, l’utilisateur acheteur et le navigateur public ne peuvent pas confirmer ; vérifier l’expiration après 15 min et le refus de replay.
- La facture, Google et le transporteur ne sont pas activés par cet essai. Le partage de profil du livreur reste hors de ce lot volontairement limité au retrait.

## Déploiement et retour arrière

Migration `supabase-retrait-qr.sql` : elle ajoute le flag par commande (désactivé par défaut), les fonctions signées côté base et l’empreinte privée du QR. Elle ne change pas le paiement. Garder l’exception Sandbox désactivée dans toute base réelle et ne jamais ajouter les données TEST hors Sandbox.

Revenir à l’aperçu précédent remet l’UI antérieure ; les commandes explicitement protégées restent bloquées côté base. Pour les commandes TEST seulement, désactiver l’exception Sandbox, archiver les preuves avant suppression si besoin, annuler/nettoyer les commandes fictives identifiées, puis retirer les produits, comptes et partenaires TEST. Ne pas supprimer de données clients ni rendre public le stockage. Les commandes historiques non activées sont compatibles avec l’ancien aperçu.

Tests : `node tests/pickup-qr-db.cjs` (PGlite) et `node tests/pickup-qr-staging-browser.cjs` (Chromium et authentifications fictives). Aucun code brut écrit au stockage du navigateur ni envoyé à un générateur/décodeur externe.
