#!/usr/bin/env python3
import pathlib
import re
import subprocess
import sys
import tempfile

FICHIERS = ["index.html", "vendeur.html", "admin.html", "livreur.html", "suivi.html", "offline.html"]
MOTIF = re.compile(r"<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>", re.S | re.I)
TYPES_JS = ("", "text/javascript", "application/javascript", "module")

erreurs = 0
for fichier in FICHIERS:
    chemin = pathlib.Path(fichier)
    if not chemin.exists():
        continue
    contenu = chemin.read_text(encoding="utf-8")
    for index, correspondance in enumerate(MOTIF.finditer(contenu), start=1):
        balise = correspondance.group(0)
        type_match = re.search(r'\btype=["\']([^"\']*)["\']', balise, re.I)
        type_script = type_match.group(1).strip().lower() if type_match else ""
        if type_script not in TYPES_JS:
            continue
        code = correspondance.group(1)
        if not code.strip():
            continue
        with tempfile.NamedTemporaryFile("w", suffix=".js", encoding="utf-8", delete=False) as temporaire:
            temporaire.write(code)
            nom = temporaire.name
        resultat = subprocess.run(["node", "--check", nom], capture_output=True, text=True)
        pathlib.Path(nom).unlink(missing_ok=True)
        if resultat.returncode != 0:
            erreurs += 1
            print(f"{fichier} script {index}: {resultat.stderr.strip()}")

if erreurs:
    print(f"{erreurs} script(s) inline invalide(s)")
    sys.exit(1)
print("Scripts inline valides")
