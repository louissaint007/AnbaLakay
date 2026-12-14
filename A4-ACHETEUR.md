# Impression A4 : interface acheteur

La vitrine affiche le bouton A4 uniquement si anbalakay_a4_checkout_info renvoie une offre active, puis retire la fiche de devis du même produit. Les autres produits ne changent pas. L’acheteur se connecte sur la page dédiée, joint une image et sélectionne quantité et zone. La confirmation de commande ne lance aucun paiement. Le prix et le minimum affichés sont informatifs; le total renvoyé par le serveur est la référence.

Les originaux JPG/PNG/WebP (5 MiB) sont convertis en PNG (10 MiB max) puis déposés dans anbalakay-quote-artwork, à l’adresse {utilisateur}/{UUID de demande}.png. Une relance conserve cet UUID et le fichier; aucune suppression n’est tentée après une réponse inconnue. Le propriétaire a accès à son historique à travers anbalakay_a4_my_orders. Les PDF ne sont pas acceptés par le stockage proposé actuellement.

Le lien /paiement-pilote.html reste caché sauf si l’offre indique pilot=true, le total serveur est exactement 25 HTG, la commande est ready_to_pay et le serveur renvoie wallet_enabled=true. Cette URL ne fait jamais un débit automatiquement. Elle doit être intégrée au même déploiement Preview protégé et configurée pour la commande, sinon wallet_enabled doit rester false. Aucun portefeuille public ni résultat simulé n’est activé par ce patch.

Test (Chrome + Playwright) : node tests/a4-buyer-browser.cjs. Toutes les requêtes Auth, stockage et RPC utilisent des fixtures; aucun débit ni fichier réel envoyé.