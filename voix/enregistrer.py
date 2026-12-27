"""Enregistre toutes les phrases d'un univers avec une des trois voix du meneur.

    python voix/enregistrer.py <voix> <univers>

Tourne sur GitHub. La voix de référence (voix/references) a été inventée avec
Qwen3-TTS VoiceDesign : elle n'imite personne. Chaque phrase est réécoutée par
une reconnaissance vocale : plusieurs prises, on garde la plus fidèle au texte.
"""
import difflib
import json
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

import numpy as np
import soundfile as sf
import torch
from faster_whisper import WhisperModel
from qwen_tts import Qwen3TTSModel

TEXTE_REFERENCE = (
    "La nuit tombe sur le village. Fermez tous les yeux. "
    "Loups-garous, réveillez-vous. Désignez votre victime. "
    "Le jour se lève. Ouvrez les yeux… Cette nuit, quelqu'un n'a pas survécu."
)
PRISES = 4
voix, univers = sys.argv[1:3]

reference = Path("reference.wav")
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", f"voix/references/{voix}.mp3", "-ac", "1", "-ar", "24000", str(reference)], check=True)
phrases = next(u for u in json.loads(Path("voix/phrases.json").read_text(encoding="utf-8"))["univers"] if u["id"] == univers)["phrases"]
sortie = Path("voix/sortie") / voix / univers
sortie.mkdir(parents=True, exist_ok=True)

modele = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-Base", device_map="cpu", dtype=torch.float32)
timbre = modele.create_voice_clone_prompt(ref_audio=str(reference), ref_text=TEXTE_REFERENCE, x_vector_only_mode=False)
oreille = WhisperModel("small", device="cpu", compute_type="int8")


def simple(t: str) -> str:
    t = unicodedata.normalize("NFD", t.lower().replace("œ", "oe"))
    return " ".join(re.findall(r"[a-z0-9]+", "".join(c for c in t if unicodedata.category(c) != "Mn")))


def rogner(son: np.ndarray, freq: int) -> np.ndarray:
    """Coupe les silences du bord : 50 ms avant, 200 ms après."""
    pas = freq // 100
    force = np.array([np.sqrt(np.mean(son[i : i + pas] ** 2)) for i in range(0, max(1, len(son) - pas), pas)])
    parle = np.where(force > max(0.004, force.max() * 0.03))[0]
    if len(parle) == 0:
        return son
    son = son[max(0, parle[0] * pas - freq // 20) : (parle[-1] + 1) * pas + freq // 5].copy()
    fondu = min(freq // 50, len(son) // 4)
    son[:fondu] *= np.linspace(0, 1, fondu)
    son[-fondu:] *= np.linspace(1, 0, fondu)
    return son


bilan = []
for n, phrase in enumerate(phrases):
    meilleure = None
    for prise in range(PRISES):
        torch.manual_seed(1000 * prise + n)
        sons, freq = modele.generate_voice_clone(text=phrase["texte"], language="French", voice_clone_prompt=timbre)
        son = rogner(np.asarray(sons[0], dtype=np.float32), freq)
        sf.write("prise.wav", son, freq)
        # 16 kHz en mémoire : la reconnaissance vocale n'ouvre aucun fichier elle-même.
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "prise.wav", "-ar", "16000", "ecoute.wav"], check=True)
        ecoute = sf.read("ecoute.wav", dtype="float32")[0]
        entendu = " ".join(s.text for s in oreille.transcribe(ecoute, language="fr", beam_size=5)[0]).strip()
        fidele = difflib.SequenceMatcher(None, simple(phrase["texte"]), simple(entendu)).ratio()
        duree = len(son) / freq
        trop = max(0.0, duree - phrase["duree_max_s"])
        note = fidele - trop * 0.2
        if meilleure is None or note > meilleure["note"]:
            meilleure = {"id": phrase["id"], "texte": phrase["texte"], "entendu": entendu, "fidele": round(fidele, 3), "duree": round(duree, 2), "max": phrase["duree_max_s"], "prise": prise, "note": note}
            sf.write("gardee.wav", son, freq)
        if fidele >= 0.95 and trop == 0:
            break
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", "gardee.wav", "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-ac", "1", "-ar", "44100", "-b:a", "80k", str(sortie / f"{phrase['id']}.mp3")], check=True)
    alerte = "A REPRENDRE" if meilleure["fidele"] < 0.85 or meilleure["duree"] > meilleure["max"] else "ok"
    meilleure["alerte"] = alerte
    bilan.append(meilleure)
    print(alerte, phrase["id"], meilleure["fidele"], f"{meilleure['duree']}/{meilleure['max']} s", "|", meilleure["entendu"], flush=True)

(sortie / "bilan.json").write_text(json.dumps(bilan, ensure_ascii=False, indent=1), encoding="utf-8")
print("bonnes :", sum(b["alerte"] == "ok" for b in bilan), "sur", len(bilan))
