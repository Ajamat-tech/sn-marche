// Connexion livreur : identifiant + PIN du compte créé à la validation du dossier.
import { makeLogin } from "../_shared/login.ts";

Deno.serve(makeLogin("livreur"));
