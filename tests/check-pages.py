#!/usr/bin/env python3
"""Échoue si un fichier local utilisé par le site publié n'est pas copié dans _site par pages.yml.

Sont vérifiés : scripts, feuilles de style, manifestes et icônes des pages publiées, et la liste de sw.js.
"""
import posixpath
import re
import shlex
import sys
from html.parser import HTMLParser
from pathlib import Path

racine = Path(__file__).resolve().parent.parent
LIENS = {"stylesheet", "manifest", "icon", "apple-touch-icon", "preload", "modulepreload"}


def fichiers_publies():
    publies = set()
    for ligne in (racine / ".github/workflows/pages.yml").read_text(encoding="utf-8").splitlines():
        mots = shlex.split(ligne.strip()) if ligne.strip().startswith("cp ") else []
        if not mots:
            continue
        for source in (m.rstrip("/") for m in mots[1:-1] if not m.startswith("-")):
            chemin = racine / source
            if chemin.is_dir() and "-r" in mots:
                publies.update(f.relative_to(racine).as_posix() for f in chemin.rglob("*") if f.is_file())
            elif chemin.is_file():
                publies.add(source)
            else:
                sys.exit(f"pages.yml copie un fichier absent du dépôt : {source}")
    if not publies:
        sys.exit("Aucune commande cp trouvée dans pages.yml : contrôle à adapter")
    return publies


def local(reference, page=""):
    """Chemin dans le dépôt, ou None pour une adresse externe."""
    reference = reference.split("#")[0].split("?")[0].strip()
    if not reference or reference.startswith("//") or re.match(r"[a-zA-Z][a-zA-Z0-9+.-]*:", reference):
        return None
    base = "" if reference.startswith("/") else posixpath.dirname(page)
    chemin = posixpath.normpath(posixpath.join(base, reference.lstrip("/")))
    return "index.html" if chemin == "." else chemin


class References(HTMLParser):
    def __init__(self):
        super().__init__()
        self.trouvees = []

    def handle_starttag(self, balise, attributs):
        a = dict(attributs)
        if balise == "script" and a.get("src"):
            self.trouvees.append(a["src"])
        elif balise == "link" and a.get("href") and LIENS & set((a.get("rel") or "").lower().split()):
            self.trouvees.append(a["href"])


publies = fichiers_publies()
manquants = {}
for page in sorted(p for p in publies if p.endswith(".html")):
    lecteur = References()
    lecteur.feed((racine / page).read_text(encoding="utf-8"))
    for reference in lecteur.trouvees:
        chemin = local(reference, page)
        if chemin and chemin not in publies:
            manquants.setdefault(chemin, set()).add(page)

liste = re.search(r"const assets = \[(.*?)\];", (racine / "sw.js").read_text(encoding="utf-8"), re.S)
if not liste:
    sys.exit("Liste « assets » introuvable dans sw.js : contrôle à adapter")
for reference in re.findall(r"""["']([^"']+)["']""", liste.group(1)):
    chemin = local(reference)
    if chemin and chemin not in publies:
        manquants.setdefault(chemin, set()).add("sw.js")

if manquants:
    for chemin, sources in sorted(manquants.items()):
        print(f"Non publié par pages.yml : {chemin} (utilisé par {', '.join(sorted(sources))})")
    sys.exit(1)
print(f"Site publié complet ({len(publies)} fichiers)")
