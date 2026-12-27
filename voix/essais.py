"""Trois voix inventées pour le meneur de Garoutom, sur les mêmes phrases.

Tourne sur GitHub. Modèle Qwen3-TTS VoiceDesign (licence Apache 2.0) : la voix
est décrite avec des mots, elle n'imite personne.
"""
import sys
from pathlib import Path

import soundfile as sf
import torch
from qwen_tts import Qwen3TTSModel

VOIX = {
    "1-vieux-conteur": "An elderly French storyteller by the fireplace. Deep, warm, slightly gravelly male voice, native French accent. Slow, calm and ominous, with a hint of malice, like telling a frightening folk tale at night.",
    "2-conteuse": "A mature French woman narrator. Low, velvety, mysterious female voice, native French accent. Slow and close to the microphone, almost whispering, intriguing and slightly unsettling.",
    "3-maitre-de-ceremonie": "A theatrical French master of ceremonies in his forties. Rich, clear baritone voice, native French accent, precise diction. Dramatic, playful and suspenseful, enjoying every word.",
}
PHRASES = [
    "La nuit tombe sur le village. Fermez tous les yeux.",
    "Loups-garous, réveillez-vous. Désignez votre victime.",
    "Le jour se lève. Ouvrez les yeux… Cette nuit, quelqu'un n'a pas survécu.",
]

nom = sys.argv[1]
torch.manual_seed(1207)
modele = Qwen3TTSModel.from_pretrained("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign", device_map="cpu", dtype=torch.float32)
sons, freq = modele.generate_voice_design(text=" ".join(PHRASES), language="French", instruct=VOIX[nom])
Path("voix/sortie").mkdir(parents=True, exist_ok=True)
sf.write(f"voix/sortie/{nom}.wav", sons[0], freq)
print(nom, f"{len(sons[0]) / freq:.1f} s")
