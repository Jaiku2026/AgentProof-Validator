"""Offline AgentProof validator for the pinned public draft 0.1.0."""

import json
import math
import re
import sys

MAX_BYTES = 131072
PATH = re.compile(r"/(?:[A-Za-z0-9._-]+(?:/[A-Za-z0-9._-]+)*)")
INDEX = re.compile(r"(?:0|[1-9][0-9]{0,9})")


def _normalize_utf16(text):
    return text.encode("utf-16-le", "surrogatepass").decode("utf-16-le", "surrogatepass")


def _unicode_length_and_bytes(text):
    # Normalize UTF-16 surrogate pairs the way JS's code point iterator does.
    text = _normalize_utf16(text)
    return len(text), sum(
        1 if ord(c) < 128 else 2 if ord(c) < 2048 else 3 if ord(c) < 65536 else 4
        for c in text
    )


def _keys(obj):
    indices, other = [], []
    for key in obj:
        if INDEX.fullmatch(key) and int(key) < 4294967295:
            indices.append(key)
        else:
            other.append(key)
    return sorted(indices, key=int) + other


def _pointer(key):
    return key.replace("~", "~0").replace("/", "~1")


def _number(value):
    return type(value) is float and math.isfinite(value)


def _unsupported_constant(value):
    raise ValueError(value)


def validate_buyer_contract(text):
    """Return {'valid': bool, 'errors': [...]}; never perform any I/O."""
    errors = []

    def err(path, keyword, **fields):
        errors.append(dict(path=path, keyword=keyword, **fields))

    def result():
        return dict(valid=not errors, errors=errors)

    def number(v, path, *, integer=False, minimum=None):
        if not _number(v) or integer and not v.is_integer():
            err(path, "type")
        elif minimum is not None and v < minimum:
            err(path, "minimum")

    def length(v, path, maximum, minimum=None):
        if not isinstance(v, str):
            err(path, "type")
            return False
        n = len(_normalize_utf16(v))
        if minimum is not None and n < minimum:
            err(path, "minLength")
        if n > maximum:
            err(path, "maxLength")
        return True

    def rule(obj, path):
        if not isinstance(obj, dict):
            err(path, "type")
            return
        for key in ("path", "op", "value"):
            if key not in obj:
                err(path, "required", property=key)
        for key in _keys(obj):
            v, p = obj[key], path + "/" + _pointer(key)
            if key == "path":
                if length(v, p, 200) and not PATH.fullmatch(v):
                    err(p, "pattern")
            elif key == "op":
                if v not in ("type", "equals", "includes", "near"):
                    err(p, "enum")
            elif key == "value":
                if not (isinstance(v, str) or type(v) is bool or _number(v)):
                    err(p, "type")
            elif key == "tolerance":
                number(v, p, minimum=0)
            else:
                err(p, "additionalProperties")
        if "op" not in obj or obj["op"] == "near":
            if "tolerance" not in obj:
                err(path, "required", property="tolerance")
            if "value" in obj:
                number(obj["value"], path + "/value")

    if not isinstance(text, str):
        err("", "inputText")
        return result()
    if len(text) > MAX_BYTES or _unicode_length_and_bytes(text)[1] > MAX_BYTES:
        err("", "inputSize")
        return result()
    try:
        # JS JSON.parse treats every number as IEEE-754 binary64, even integer literals.
        normalized = _normalize_utf16(text)
        obj = json.loads(normalized, parse_float=float, parse_int=float, parse_constant=_unsupported_constant,
                         object_pairs_hook=lambda pairs: {_normalize_utf16(k): v for k, v in pairs})
    except (ValueError, RecursionError):
        err("", "json")
        return result()
    if not isinstance(obj, dict):
        err("", "type")
        return result()
    for key in ("version", "operation", "format", "rules"):
        if key not in obj:
            err("", "required", property=key)
    for key in _keys(obj):
        v, p = obj[key], "/" + _pointer(key)
        if key == "version":
            if v != "0.1.0":
                err(p, "const")
        elif key == "operation":
            length(v, p, 160, 1)
        elif key == "format":
            if v not in ("json", "text", "csv", "pdf"):
                err(p, "enum")
        elif key == "maxAgeSeconds":
            number(v, p, integer=True, minimum=0)
        elif key in ("primarySources", "rules"):
            if not isinstance(v, list):
                err(p, "type")
                continue
            if len(v) > (20 if key == "primarySources" else 40):
                err(p, "maxItems")
            if key == "primarySources":
                if all(isinstance(z, str) for z in v) and len({_normalize_utf16(z) for z in v}) != len(v):
                    err(p, "uniqueItems")
                for i, z in enumerate(v):
                    length(z, p + "/" + str(i), 160)
            else:
                for i, z in enumerate(v):
                    rule(z, p + "/" + str(i))
        else:
            err(p, "additionalProperties")
    return result()


def main(argv=None):
    """Read an explicit file or stdin. CLI errors never log input content."""
    argv = sys.argv[1:] if argv is None else argv
    if len(argv) > 1:
        print("usage: python3 validator.py [FILE|-]", file=sys.stderr)
        return 2
    try:
        if not argv or argv[0] == "-":
            data = sys.stdin.buffer.read(MAX_BYTES + 1)
        else:
            with open(argv[0], "rb") as stream:
                data = stream.read(MAX_BYTES + 1)
    except OSError:
        print("cannot read input", file=sys.stderr)
        return 2
    if len(data) > MAX_BYTES:
        out = dict(valid=False, errors=[dict(path="", keyword="inputSize")])
    else:
        try:
            out = validate_buyer_contract(data.decode("utf-8"))
        except UnicodeDecodeError:
            out = dict(valid=False, errors=[dict(path="", keyword="json")])
    print(json.dumps(out, ensure_ascii=True, separators=(",", ":")))
    return 0 if out["valid"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
