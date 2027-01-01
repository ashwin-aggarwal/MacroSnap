#!/usr/bin/env python3
"""Builds the ready-made iPhone Shortcut. Needs a Mac; signing sends a copy to Apple.

Usage: python3 scripts/build-shortcut.py "Log meal.shortcut"

It holds no address or token: both are asked for when someone installs it.
"""
import plistlib
import subprocess
import sys
import tempfile
from pathlib import Path

MARK = "\ufffc"  # stands where a variable goes inside text


def uid(n):
    return f"00000000-0000-4000-8000-{n:012d}"


def output(n, name):
    return {"Type": "ActionOutput", "OutputUUID": uid(n), "OutputName": name}


def text(before="", var=None):
    value = {"string": before + (MARK if var else ""), "attachmentsByRange": {f"{{{len(before)}, 1}}": var} if var else {}}
    return {"Value": value, "WFSerializationType": "WFTextTokenString"}


def attachment(var):
    return {"Value": var, "WFSerializationType": "WFTextTokenAttachment"}


def row(key, kind, value):
    return {"WFItemType": kind, "WFKey": text(key), "WFValue": value}


def rows(*items):
    return {"Value": {"WFDictionaryFieldValueItems": list(items)}, "WFSerializationType": "WFDictionaryFieldValue"}


def action(name, **params):
    return {"WFWorkflowActionIdentifier": f"is.workflow.actions.{name}", "WFWorkflowActionParameters": params}


ADDRESS, TOKEN, PHOTO, RESIZED, REPLY, MESSAGE = range(1, 7)

actions = [
    action("comment", WFCommentActionText="MacroSnap: take a photo of a meal and save it to your journal.\n\nThe two boxes below are your address and your private token. Do not share this Shortcut once they are filled in."),
    action("gettext", UUID=uid(ADDRESS), CustomOutputName="Address", WFTextActionText=""),
    action("gettext", UUID=uid(TOKEN), CustomOutputName="Token", WFTextActionText=""),
    action("takephoto", UUID=uid(PHOTO)),
    action("image.resize", UUID=uid(RESIZED), WFImage=attachment(output(PHOTO, "Photo")), WFImageResizeKey="Longest Edge", WFImageResizeLength="1600"),
    action(
        "downloadurl",
        UUID=uid(REPLY),
        WFURL=text(var=output(ADDRESS, "Address")),
        WFHTTPMethod="POST",
        ShowHeaders=True,
        WFHTTPHeaders=rows(row("Authorization", 0, text(var=output(TOKEN, "Token")))),
        WFHTTPBodyType="Form",
        WFFormValues=rows(row("photo", 5, {"Value": attachment(output(RESIZED, "Resized Image")), "WFSerializationType": "WFTokenAttachmentParameterState"})),
    ),
    action("getvalueforkey", UUID=uid(MESSAGE), WFInput=attachment(output(REPLY, "Contents of URL")), WFGetDictionaryValueType="Value", WFDictionaryKey="message"),
    action("showresult", Text=text(var=output(MESSAGE, "Dictionary Value"))),
]


def question(index, prompt):
    return {"ActionIndex": index, "Category": "Parameter", "ParameterKey": "WFTextActionText", "DefaultValue": "", "Text": prompt}


workflow = {
    "WFWorkflowActions": actions,
    "WFWorkflowImportQuestions": [
        question(1, "Paste your MacroSnap address. In MacroSnap: Settings, iPhone Shortcut, Copy address."),
        question(2, "Paste your token. In MacroSnap: Settings, iPhone Shortcut, Create token, Copy token."),
    ],
    "WFWorkflowIcon": {"WFWorkflowIconStartColor": 463140863, "WFWorkflowIconGlyphNumber": 61440},
    "WFWorkflowClientVersion": "1113",
    "WFWorkflowMinimumClientVersion": 900,
    "WFWorkflowMinimumClientVersionString": "900",
    "WFWorkflowInputContentItemClasses": [],
    "WFWorkflowTypes": [],
    "WFWorkflowHasShortcutInputVariables": False,
}

out = Path(sys.argv[1] if len(sys.argv) > 1 else "Log meal.shortcut").resolve()
with tempfile.TemporaryDirectory() as tmp:
    raw = Path(tmp) / out.name
    raw.write_bytes(plistlib.dumps(workflow, fmt=plistlib.FMT_BINARY))
    subprocess.run(["shortcuts", "sign", "--mode", "anyone", "--input", str(raw), "--output", str(out)], check=True)
print(f"Wrote {out}")
