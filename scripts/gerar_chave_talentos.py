"""Chave do Banco de Talentos (CA-01 · Gestão, pedido do usuário em 2026-12-03).

Currículo tem nome, telefone, CPF e endereço, e o repositório/site é público,
então tudo é gravado cifrado (decisão do usuário: "Cifrado com senha"):

  - par RSA-OAEP 3072 (SHA-256). A chave PÚBLICA fica aberta: o formulário
    do QR code (talentos.html) cifra o currículo com ela e não consegue ler
    nada depois de enviado;
  - a chave PRIVADA fica cifrada com a senha do RH (PBKDF2-SHA256 -> AES-GCM).
    Só a tela banco-talentos.html, com a senha, abre os currículos;
  - "escrita": hash de um token derivado da senha. A API (api/talentos.js)
    só aceita alterar/excluir candidato com esse token, para ninguém de fora
    sobrescrever registros.

A senha fica fora do git: scripts/.talentos_senha (gitignored) ou a
variável TALENTOS_SENHA. Saída: o JSON da chave (vai no branch de dados
banco-talentos-dados, arquivo chave.json).

ATENÇÃO: gerar uma chave nova torna ilegíveis os currículos já enviados.
Para TROCAR A SENHA mantendo os currículos, use --trocar-senha <chave.json atual>:
recifra a mesma chave privada com a senha nova.

Uso:
  python scripts/gerar_chave_talentos.py <saida.json>
  python scripts/gerar_chave_talentos.py <saida.json> --trocar-senha <chave_atual.json> <senha_antiga>
"""
import base64
import hashlib
import json
import os
import sys
from pathlib import Path

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa
from cryptography.hazmat.primitives.ciphers.aead import AESGCM
from cryptography.hazmat.primitives.kdf.pbkdf2 import PBKDF2HMAC

ITER = 250_000
b64 = lambda b: base64.b64encode(b).decode()
d64 = base64.b64decode


def pbkdf2(senha, sal):
    return PBKDF2HMAC(algorithm=hashes.SHA256(), length=32, salt=sal, iterations=ITER).derive(senha.encode("utf-8"))


def senha_local():
    arq = Path(__file__).with_name(".talentos_senha")
    s = os.environ.get("TALENTOS_SENHA") or (arq.read_text(encoding="utf-8").strip() if arq.exists() else "")
    if not s:
        sys.exit(f"Sem senha: crie {arq} ou defina TALENTOS_SENHA.")
    return s


def montar(pkcs8, spki, senha):
    sal, iv, sal_e = os.urandom(16), os.urandom(12), os.urandom(16)
    return {
        "v": 1,
        "alg": "RSA-OAEP-3072/SHA-256 + AES-GCM-256",
        "publica": b64(spki),
        "privada": {"kdf": "PBKDF2-SHA256", "iter": ITER, "sal": b64(sal), "iv": b64(iv),
                    "dados": b64(AESGCM(pbkdf2(senha, sal)).encrypt(iv, pkcs8, None))},
        # token de escrita = PBKDF2(senha, sal_e); a API guarda só o SHA-256 dele
        "escrita": {"kdf": "PBKDF2-SHA256", "iter": ITER, "sal": b64(sal_e),
                    "hash": hashlib.sha256(pbkdf2(senha, sal_e)).hexdigest()},
    }


def main(args):
    if not args:
        sys.exit(__doc__)
    saida, senha = Path(args[0]), senha_local()
    if len(args) >= 4 and args[1] == "--trocar-senha":
        atual = json.loads(Path(args[2]).read_text(encoding="utf-8"))
        p = atual["privada"]
        pkcs8 = AESGCM(pbkdf2(args[3], d64(p["sal"]))).decrypt(d64(p["iv"]), d64(p["dados"]), None)
        spki = d64(atual["publica"])
    else:
        chave = rsa.generate_private_key(public_exponent=65537, key_size=3072)
        pkcs8 = chave.private_bytes(serialization.Encoding.DER, serialization.PrivateFormat.PKCS8, serialization.NoEncryption())
        spki = chave.public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    saida.write_text(json.dumps(montar(pkcs8, spki, senha), indent=1), encoding="utf-8")
    print(f"-> {saida}")


if __name__ == "__main__":
    main(sys.argv[1:])
