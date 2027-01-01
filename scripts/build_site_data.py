#!/usr/bin/env python3
"""Build the website catalogue from the curated README entries."""

from __future__ import annotations

import argparse
import copy
import datetime
import hashlib
import json
import re
import sys
import urllib.parse
from collections import OrderedDict
from pathlib import Path

from validate_readme import canonical_url_key, collect_entries, load_tags, slugify


EXCLUDED_SECTIONS = {
    "Contents",
    "Legend",
    "Related Topics To Watch",
    "Contributing",
    "License",
}


CAPABILITY_GROUPS = (
    {
        "id": "foundations",
        "title": "Knowledge And Industrial Base",
        "shortTitle": "Foundations",
        "description": "Discovery, public-sector provenance, manufacturing, repair, and research datasets.",
        "tone": "ink",
        "sections": (
            "Curated Lists And Indexes",
            "Government And Defence OSS Hubs",
            "Defence Industrial Base, Manufacturing, And Field Repair",
            "Research Datasets",
        ),
    },
    {
        "id": "air-systems",
        "title": "Air Systems And Payloads",
        "shortTitle": "Air Systems",
        "description": "Airframes, avionics, payloads, ground control, flight review, and survey workflows.",
        "tone": "orange",
        "sections": (
            "Drone And UxV Autopilots",
            "Drone Hardware And FPV",
            "Open Hardware, Airframes, And Vehicle Design",
            "Power, Propulsion, And Endurance Modeling",
            "Drone Payloads And Payload Integration",
            "Drone Payload Delivery And Logistics",
            "Ground Control And MAVLink",
            "Flight Logs, Telemetry Analytics, And Incident Review",
            "Mission Planning, Survey, And Photogrammetry Workflows",
        ),
    },
    {
        "id": "autonomy-navigation",
        "title": "Autonomy And Navigation",
        "shortTitle": "Autonomy",
        "description": "Navigation, perception, onboard AI, path planning, and multi-vehicle coordination.",
        "tone": "acid",
        "sections": (
            "Autonomy, Robotics, And Simulation",
            "Guidance, Navigation, And Path Planning",
            "GPS-Denied Navigation, SLAM, And Terrain Mapping",
            "Autonomous Perception, Tracking, And Guidance",
            "Onboard Edge AI And Embedded Perception",
            "Drone Coordination, Deconfliction, And Detect-And-Avoid",
        ),
    },
    {
        "id": "sensing-spectrum",
        "title": "Sensing, Spectrum, And Counter-UAS",
        "shortTitle": "Sensing",
        "description": "RF analysis, radar, identification, airspace awareness, and counter-UAS sensing.",
        "tone": "blue",
        "sections": (
            "Jamming Detection And RF Interference Monitoring",
            "SDR And Signal Analysis",
            "Radar",
            "Remote ID",
            "UTM, U-Space, Geofencing, And Airspace Compliance",
            "Counter-UAS Detection And Tracking",
            "Counter-UAS Detection Infrastructure",
            "AI-Assisted Drone Detection And Sensor Fusion",
            "Air Picture, C2, And Sensor Analysis",
            "Camouflage Detection And Remote-Sensing Tooling",
        ),
    },
    {
        "id": "command-isr",
        "title": "Command, Communications, And ISR",
        "shortTitle": "C2 And ISR",
        "description": "Situational awareness, tactical networks, resilient links, space systems, and air tracking.",
        "tone": "green",
        "sections": (
            "TAK, C2, And Situational Awareness",
            "Battlefield C2, Drone Tasking, And Shared Air Picture",
            "Field Communications And Mesh",
            "Resilient Links, Mesh, And GNSS-Denied Navigation",
            "Space, Satellite Communications, And ISR",
            "Video, Telemetry Links, And Payload Streaming",
            "ADS-B And Air Tracking",
        ),
    },
    {
        "id": "geospatial-response",
        "title": "Geospatial And Response",
        "shortTitle": "Geospatial",
        "description": "Mapping, imagery, infrastructure assessment, hazard monitoring, field health logistics, and disaster response.",
        "tone": "magenta",
        "sections": (
            "Geospatial Intelligence, Mapping, And Imagery",
            "Critical Infrastructure Protection And Damage Assessment",
            "Emergency Response, Search And Rescue, And Disaster Mapping",
            "CBRN, Hazard Modeling, And Environmental Monitoring",
            "Field Medical And Health Logistics",
        ),
    },
    {
        "id": "simulation-training",
        "title": "Simulation And Training",
        "shortTitle": "Simulation",
        "description": "Engagement models, physics, digital twins, synthetic data, and training interoperability.",
        "tone": "orange",
        "sections": (
            "Defence Engagement Simulation And C2",
            "Electromagnetic, RF, Optical, And Multiphysics Simulation",
            "Training And Simulation Interoperability",
            "High-Fidelity Simulation, Digital Twins, And Synthetic Data",
        ),
    },
    {
        "id": "multi-domain-robotics",
        "title": "Ground, Maritime, And EOD",
        "shortTitle": "Field Robotics",
        "description": "Ground, surface, and underwater robotics, logistics, maritime operations, and mine action.",
        "tone": "green",
        "sections": (
            "Ground, Surface, And Underwater Robotics",
            "UGV Logistics, CASEVAC, And Ground Robotics",
            "Maritime USVs And Naval Drone Operations",
            "Mine Action, EOD, And Humanitarian Demining",
        ),
    },
)


def capability_lookup(section_order: list[str]) -> tuple[dict[str, str], list[dict[str, object]]]:
    """Validate and index the editorial capability taxonomy."""
    section_to_group: dict[str, str] = {}
    duplicate_sections: list[str] = []
    for group in CAPABILITY_GROUPS:
        for section in group["sections"]:
            if section in section_to_group:
                duplicate_sections.append(section)
            section_to_group[section] = group["id"]

    catalogue_sections = {section for section in section_order if section != "Start Here"}
    mapped_sections = set(section_to_group)
    missing = sorted(catalogue_sections - mapped_sections)
    unknown = sorted(mapped_sections - catalogue_sections)
    if missing or unknown or duplicate_sections:
        details = []
        if missing:
            details.append("unmapped sections: " + ", ".join(missing))
        if unknown:
            details.append("unknown mapped sections: " + ", ".join(unknown))
        if duplicate_sections:
            details.append("sections mapped more than once: " + ", ".join(sorted(duplicate_sections)))
        raise ValueError("Capability taxonomy is invalid; " + "; ".join(details))

    groups = [
        {
            "id": group["id"],
            "title": group["title"],
            "shortTitle": group["shortTitle"],
            "description": group["description"],
            "tone": group["tone"],
            "sections": list(group["sections"]),
        }
        for group in CAPABILITY_GROUPS
    ]
    return section_to_group, groups


def clean_description(description: str) -> str:
    """Remove README metadata tags and presentation-only Markdown."""
    description = re.sub(r"\s*`[^`]+`", "", description).strip()
    description = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", description)
    return re.sub(r"\s+", " ", description)


MAP_LABEL_LIMIT = 24
GITHUB_NON_REPOS = {"orgs", "topics", "collections", "search", "sponsors", "marketplace", "features"}


def github_repo_key(url: str) -> str | None:
    """Return "owner/repo" in lower case for a GitHub repository URL."""
    parsed = urllib.parse.urlsplit(url)
    if parsed.netloc.casefold().removeprefix("www.") != "github.com":
        return None
    parts = [part for part in parsed.path.split("/") if part]
    if len(parts) < 2 or parts[0].casefold() in GITHUB_NON_REPOS:
        return None
    return f"{parts[0]}/{parts[1].removesuffix('.git')}".casefold()


def load_github_facts(github_path: Path | None) -> dict[str, object]:
    if github_path is None or not github_path.exists():
        return {"fetched": None, "repos": {}}
    document = json.loads(github_path.read_text(encoding="utf-8"))
    repos = document.get("repos")
    if not isinstance(repos, dict):
        raise ValueError(f"{github_path} must contain a repos object")
    return {"fetched": document.get("fetched"), "repos": repos}


def host_metadata(url: str) -> tuple[str, str | None]:
    parsed = urllib.parse.urlsplit(url)
    host = parsed.netloc.casefold().removeprefix("www.")
    owner = None
    if host == "github.com":
        parts = [part for part in parsed.path.split("/") if part]
        if len(parts) >= 2:
            owner = urllib.parse.unquote(parts[0])
    return host, owner


def require_string(value: object, context: str) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"{context} must be a non-empty string")
    return value.strip()


def require_string_list(value: object, context: str) -> list[str]:
    if not isinstance(value, list) or not value:
        raise ValueError(f"{context} must be a non-empty list")
    return [require_string(item, f"{context} item") for item in value]


def validate_evidence_refs(
    value: object,
    source_ids: set[str],
    context: str,
) -> list[str]:
    refs = require_string_list(value, context)
    unknown = sorted(set(refs) - source_ids)
    if unknown:
        raise ValueError(f"{context} references unknown sources: {', '.join(unknown)}")
    if len(refs) != len(set(refs)):
        raise ValueError(f"{context} contains duplicate source references")
    return refs


def collect_evidence_refs(value: object) -> list[str]:
    """Collect evidence ids in document order from a validated workflow object."""
    refs: list[str] = []
    if isinstance(value, dict):
        for key, child in value.items():
            if key in ("evidence", "usageReports") and isinstance(child, list):
                refs.extend(child)
            else:
                refs.extend(collect_evidence_refs(child))
    elif isinstance(value, list):
        for child in value:
            refs.extend(collect_evidence_refs(child))
    return refs


def validate_workflow_data(
    workflows_path: Path,
    resources: OrderedDict[str, dict[str, object]],
) -> dict[str, object]:
    """Validate source-backed recipes and resolve their README resources."""
    document = json.loads(workflows_path.read_text(encoding="utf-8"))
    if document.get("version") != 1:
        raise ValueError("Workflow data version must be 1")

    evidence_types = document.get("evidenceTypes")
    if not isinstance(evidence_types, dict) or not evidence_types:
        raise ValueError("Workflow evidenceTypes must be a non-empty object")
    for evidence_id, evidence_type in evidence_types.items():
        require_string(evidence_id, "Evidence type id")
        if not isinstance(evidence_type, dict):
            raise ValueError(f"Evidence type {evidence_id} must be an object")
        require_string(evidence_type.get("label"), f"Evidence type {evidence_id} label")
        require_string(
            evidence_type.get("description"),
            f"Evidence type {evidence_id} description",
        )

    evidence_classes = document.get("evidenceClasses")
    if not isinstance(evidence_classes, dict) or not evidence_classes:
        raise ValueError("Workflow evidenceClasses must be a non-empty object")
    for class_id, evidence_class in evidence_classes.items():
        require_string(class_id, "Evidence class id")
        if not isinstance(evidence_class, dict):
            raise ValueError(f"Evidence class {class_id} must be an object")
        require_string(evidence_class.get("label"), f"Evidence class {class_id} label")
        require_string(
            evidence_class.get("description"),
            f"Evidence class {class_id} description",
        )

    source_types = document.get("sourceTypes")
    if not isinstance(source_types, dict) or not source_types:
        raise ValueError("Workflow sourceTypes must be a non-empty object")
    for type_id, source_type in source_types.items():
        require_string(type_id, "Source type id")
        if not isinstance(source_type, dict):
            raise ValueError(f"Source type {type_id} must be an object")
        require_string(source_type.get("label"), f"Source type {type_id} label")
        require_string(
            source_type.get("description"),
            f"Source type {type_id} description",
        )

    sources = document.get("sources")
    if not isinstance(sources, list) or not sources:
        raise ValueError("Workflow sources must be a non-empty list")
    source_ids: set[str] = set()
    for index, source in enumerate(sources, start=1):
        if not isinstance(source, dict):
            raise ValueError(f"Workflow source {index} must be an object")
        source_id = require_string(source.get("id"), f"Workflow source {index} id")
        if source_id in source_ids:
            raise ValueError(f"Duplicate workflow source id: {source_id}")
        source_ids.add(source_id)
        require_string(source.get("title"), f"Workflow source {source_id} title")
        require_string(source.get("publisher"), f"Workflow source {source_id} publisher")
        if source.get("type") not in source_types:
            raise ValueError(f"Workflow source {source_id} uses an unknown source type")
        if source.get("evidenceClass") not in evidence_classes:
            raise ValueError(f"Workflow source {source_id} uses an unknown evidence class")
        if source["evidenceClass"] == "usage-report":
            if source["type"] != "public-usage-report":
                raise ValueError(f"Workflow source {source_id} requires a public usage report")
            for field in ("organisation", "context", "published"):
                require_string(source.get(field), f"Workflow source {source_id} {field}")
            datetime.date.fromisoformat(source["published"])
        source_url = require_string(source.get("url"), f"Workflow source {source_id} url")
        parsed_url = urllib.parse.urlsplit(source_url)
        if parsed_url.scheme != "https" or not parsed_url.netloc:
            raise ValueError(f"Workflow source {source_id} must use an absolute HTTPS URL")
        accessed = require_string(
            source.get("accessed"),
            f"Workflow source {source_id} accessed date",
        )
        try:
            datetime.date.fromisoformat(accessed)
        except ValueError as error:
            raise ValueError(
                f"Workflow source {source_id} accessed date must use YYYY-MM-DD"
            ) from error
        if source["type"] == "public-usage-report":
            if source["evidenceClass"] != "usage-report" or source["published"] > accessed:
                raise ValueError(f"Workflow source {source_id} has inconsistent usage report metadata")
        require_string_list(source.get("supports"), f"Workflow source {source_id} supports")

    report_ids = {s["id"] for s in sources if s["evidenceClass"] == "usage-report"}
    # Only a stage may cite a usage report. It cannot establish compatibility.
    technical_ids = source_ids - report_ids
    sample_hashes = {}
    source_urls = {item["id"]: item["url"].split("#", 1)[0].rstrip("/") for item in sources}
    workflows = document.get("workflows")
    if not isinstance(workflows, list) or not workflows:
        raise ValueError("Workflow data must contain at least one workflow")

    workflow_ids: set[str] = set()
    resolved_workflows: list[dict[str, object]] = []
    compatibility: list[dict[str, object]] = []
    for workflow_index, raw_workflow in enumerate(workflows, start=1):
        if not isinstance(raw_workflow, dict):
            raise ValueError(f"Workflow {workflow_index} must be an object")
        workflow = copy.deepcopy(raw_workflow)
        workflow_id = require_string(workflow.get("id"), f"Workflow {workflow_index} id")
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", workflow_id):
            raise ValueError(f"Workflow id must be a lowercase slug: {workflow_id}")
        if workflow_id in workflow_ids:
            raise ValueError(f"Duplicate workflow id: {workflow_id}")
        workflow_ids.add(workflow_id)

        for field in ("title", "category", "summary", "outcome"):
            require_string(workflow.get(field), f"Workflow {workflow_id} {field}")
        if workflow.get("evidenceType") not in evidence_types:
            raise ValueError(f"Workflow {workflow_id} uses an unknown evidence type")
        reviewed = require_string(workflow.get("reviewed"), f"Workflow {workflow_id} reviewed")
        try:
            datetime.date.fromisoformat(reviewed)
        except ValueError as error:
            raise ValueError(
                f"Workflow {workflow_id} reviewed date must use YYYY-MM-DD"
            ) from error
        require_string_list(workflow.get("assumptions"), f"Workflow {workflow_id} assumptions")

        stages = workflow.get("stages")
        if not isinstance(stages, list) or len(stages) < 2:
            raise ValueError(f"Workflow {workflow_id} must contain at least two stages")
        stage_ids: set[str] = set()
        resource_ids: list[str] = []
        for stage_index, stage in enumerate(stages, start=1):
            if not isinstance(stage, dict):
                raise ValueError(f"Workflow {workflow_id} stage {stage_index} must be an object")
            stage_id = require_string(
                stage.get("id"),
                f"Workflow {workflow_id} stage {stage_index} id",
            )
            if stage_id in stage_ids:
                raise ValueError(f"Workflow {workflow_id} has duplicate stage id: {stage_id}")
            stage_ids.add(stage_id)
            for field in ("title", "purpose"):
                require_string(stage.get(field), f"Workflow {workflow_id} stage {stage_id} {field}")
            require_string_list(stage.get("inputs"), f"Workflow {workflow_id} stage {stage_id} inputs")
            require_string_list(stage.get("outputs"), f"Workflow {workflow_id} stage {stage_id} outputs")
            if stage.get("evidenceType") not in evidence_types:
                raise ValueError(
                    f"Workflow {workflow_id} stage {stage_id} uses an unknown evidence type"
                )
            if "usageReports" in stage:
                validate_evidence_refs(stage["usageReports"], report_ids, f"Stage {stage_id} usageReports")
            validate_evidence_refs(
                stage.get("evidence"),
                technical_ids,
                f"Workflow {workflow_id} stage {stage_id} evidence",
            )

            resource_url = require_string(
                stage.get("resourceUrl"),
                f"Workflow {workflow_id} stage {stage_id} resourceUrl",
            )
            resource_key = canonical_url_key(resource_url)
            if resource_key not in resources:
                raise ValueError(
                    f"Workflow {workflow_id} stage {stage_id} references a resource "
                    f"that is not in README.md: {resource_url}"
                )
            stage["resourceId"] = resources[resource_key]["id"]
            resource_ids.append(stage["resourceId"])

            checks = stage.get("operatorChecks")
            if not isinstance(checks, list) or not checks:
                raise ValueError(
                    f"Workflow {workflow_id} stage {stage_id} must include operator checks"
                )
            for check_index, check in enumerate(checks, start=1):
                if not isinstance(check, dict):
                    raise ValueError(
                        f"Workflow {workflow_id} stage {stage_id} check {check_index} "
                        "must be an object"
                    )
                require_string(
                    check.get("text"),
                    f"Workflow {workflow_id} stage {stage_id} check {check_index} text",
                )
                validate_evidence_refs(
                    check.get("evidence"),
                    technical_ids,
                    f"Workflow {workflow_id} stage {stage_id} check {check_index} evidence",
                )

        handoffs = workflow.get("handoffs")
        if not isinstance(handoffs, list) or len(handoffs) != len(stages) - 1:
            raise ValueError(
                f"Workflow {workflow_id} must have one handoff between each adjacent stage"
            )
        expected_edges = [
            (stages[index]["id"], stages[index + 1]["id"])
            for index in range(len(stages) - 1)
        ]
        actual_edges: list[tuple[str, str]] = []
        for handoff_index, handoff in enumerate(handoffs, start=1):
            if not isinstance(handoff, dict):
                raise ValueError(f"Workflow {workflow_id} handoff {handoff_index} must be an object")
            edge = (
                require_string(handoff.get("from"), f"Workflow {workflow_id} handoff from"),
                require_string(handoff.get("to"), f"Workflow {workflow_id} handoff to"),
            )
            actual_edges.append(edge)
            for field in ("label", "method", "artifact", "mapLabel", "relationshipType", "explanation"):
                require_string(
                    handoff.get(field),
                    f"Workflow {workflow_id} handoff {edge[0]} to {edge[1]} {field}",
                )
            if len(handoff["mapLabel"]) > MAP_LABEL_LIMIT:
                raise ValueError(
                    f"Workflow {workflow_id} handoff {edge[0]} to {edge[1]} mapLabel "
                    f"must be {MAP_LABEL_LIMIT} characters or fewer so it fits on a diagram arrow"
                )
            if handoff.get("evidenceType") not in evidence_types:
                raise ValueError(
                    f"Workflow {workflow_id} handoff {edge[0]} to {edge[1]} "
                    "uses an unknown evidence type"
                )
            validate_evidence_refs(
                handoff.get("evidence"),
                technical_ids,
                f"Workflow {workflow_id} handoff {edge[0]} to {edge[1]} evidence",
            )
            if handoff["evidenceType"] == "cross-source":
                distinct_sources = {source_urls[ref] for ref in handoff["evidence"]}
                if len(distinct_sources) < 2:
                    raise ValueError(f"Workflow {workflow_id} format match requires two distinct sources")
        if actual_edges != expected_edges:
            raise ValueError(
                f"Workflow {workflow_id} handoffs must follow the declared stage order"
            )

        stage_by_id = {stage["id"]: stage for stage in stages}
        for handoff_index, handoff in enumerate(handoffs, start=1):
            from_stage = stage_by_id[handoff["from"]]
            to_stage = stage_by_id[handoff["to"]]
            handoff["fromResourceId"] = from_stage["resourceId"]
            handoff["toResourceId"] = to_stage["resourceId"]
            compatibility.append(
                {
                    "id": f"{workflow_id}-{handoff_index}",
                    "workflowId": workflow_id,
                    "workflowTitle": workflow["title"],
                    "fromResourceId": handoff["fromResourceId"],
                    "toResourceId": handoff["toResourceId"],
                    "label": handoff["label"],
                    "method": handoff["method"],
                    "artifact": handoff["artifact"],
                    "mapLabel": handoff["mapLabel"],
                    "relationshipType": handoff["relationshipType"],
                    "evidenceType": handoff["evidenceType"],
                    "explanation": handoff["explanation"],
                    "evidence": handoff["evidence"],
                }
            )

        sample_data = workflow.get("sampleData", [])
        if not isinstance(sample_data, list):
            raise ValueError(f"Workflow {workflow_id} sampleData must be a list")
        for sample_index, sample in enumerate(sample_data, start=1):
            if not isinstance(sample, dict):
                raise ValueError(
                    f"Workflow {workflow_id} sampleData item {sample_index} must be an object"
                )
            for field in ("title", "format", "url", "note"):
                require_string(
                    sample.get(field),
                    f"Workflow {workflow_id} sampleData item {sample_index} {field}",
                )
            sample_url = urllib.parse.urlsplit(sample["url"])
            if sample_url.scheme != "https" or not sample_url.netloc:
                raise ValueError(
                    f"Workflow {workflow_id} sampleData item {sample_index} "
                    "must use an absolute HTTPS URL"
                )
            if "imageProbe" in sample:
                image = urllib.parse.urlsplit(require_string(sample["imageProbe"], "imageProbe"))
                if image.scheme != "https" or image.hostname != "raw.githubusercontent.com":
                    raise ValueError(f"Workflow {workflow_id} invalid sample imageProbe")
            digest = sample.get("sha256")
            if "sha256" in sample and not re.fullmatch(r"[0-9a-f]{64}", require_string(digest, "sha256")):
                raise ValueError(f"Workflow {workflow_id} invalid sample sha256")
            if sample_hashes.setdefault(sample["url"], digest) != digest:
                raise ValueError(f"Inconsistent sample sha256 for {sample['url']}")
            validate_evidence_refs(
                sample.get("evidence"),
                technical_ids,
                f"Workflow {workflow_id} sampleData item {sample_index} evidence",
            )

        if "reproduction" in workflow:
            run = workflow["reproduction"]
            if not isinstance(run, dict) or len(sample_data) != 1 or not sample_data[0].get("sha256"):
                raise ValueError(f"Workflow {workflow_id} reproduction needs one pinned sample")
            for field in ("date", "environment", "result", "scope"):
                require_string(run.get(field), f"Workflow {workflow_id} reproduction {field}")
            if datetime.date.fromisoformat(run["date"]) > datetime.date.fromisoformat(reviewed):
                raise ValueError(f"Workflow {workflow_id} reproduction postdates its review")

        for collection_name in ("validation", "limitations", "requirements"):
            collection = workflow.get(collection_name)
            if not isinstance(collection, list) or not collection:
                raise ValueError(f"Workflow {workflow_id} {collection_name} must be non-empty")
            for item_index, item in enumerate(collection, start=1):
                if not isinstance(item, dict):
                    raise ValueError(
                        f"Workflow {workflow_id} {collection_name} item {item_index} "
                        "must be an object"
                    )
                text_field = "detail" if collection_name == "validation" else "text"
                require_string(
                    item.get(text_field),
                    f"Workflow {workflow_id} {collection_name} item {item_index} {text_field}",
                )
                if collection_name == "validation":
                    require_string(
                        item.get("id"),
                        f"Workflow {workflow_id} validation item {item_index} id",
                    )
                    require_string(
                        item.get("label"),
                        f"Workflow {workflow_id} validation item {item_index} label",
                    )
                validate_evidence_refs(
                    item.get("evidence"),
                    technical_ids,
                    f"Workflow {workflow_id} {collection_name} item {item_index} evidence",
                )

        alternatives = workflow.get("alternatives", [])
        if not isinstance(alternatives, list):
            raise ValueError(f"Workflow {workflow_id} alternatives must be a list")
        for item_index, item in enumerate(alternatives, start=1):
            if not isinstance(item, dict):
                raise ValueError(
                    f"Workflow {workflow_id} alternatives item {item_index} must be an object"
                )
            require_string(
                item.get("text"),
                f"Workflow {workflow_id} alternatives item {item_index} text",
            )
            validate_evidence_refs(
                item.get("evidence"),
                technical_ids,
                f"Workflow {workflow_id} alternatives item {item_index} evidence",
            )

        workflow["resourceIds"] = list(dict.fromkeys(resource_ids))
        workflow["sourceIds"] = list(dict.fromkeys(collect_evidence_refs(workflow)))
        resolved_workflows.append(workflow)

    return {
        "evidenceTypes": evidence_types,
        "evidenceClasses": evidence_classes,
        "sourceTypes": source_types,
        "workflowSources": sources,
        "workflows": resolved_workflows,
        "compatibility": compatibility,
    }


def build_catalog(
    readme_path: Path,
    tags_path: Path,
    workflows_path: Path,
    github_path: Path | None = None,
) -> dict[str, object]:
    markdown = readme_path.read_text(encoding="utf-8")
    entries, errors = collect_entries(markdown)
    if errors:
        raise ValueError("README entries are invalid:\n" + "\n".join(errors))

    tag_definitions = json.loads(tags_path.read_text(encoding="utf-8"))
    allowed_tags = load_tags(tags_path)
    # Names and canonical URLs can change without invalidating existing shortlists.
    stable_path = tags_path.with_name("resource-ids.json")
    stable_ids = json.loads(stable_path.read_text(encoding="utf-8")) if stable_path.exists() else {}
    resources: OrderedDict[str, dict[str, object]] = OrderedDict()
    section_order: list[str] = []

    for entry in entries:
        if entry.section in EXCLUDED_SECTIONS:
            continue
        if entry.section not in section_order:
            section_order.append(entry.section)

        unknown_tags = set(entry.tags) - allowed_tags
        if unknown_tags:
            unknown = ", ".join(sorted(unknown_tags))
            raise ValueError(f"{entry.name} uses unknown tags: {unknown}")

        canonical_url = canonical_url_key(entry.url)
        description = clean_description(entry.description)
        appearance = {
            "section": entry.section,
            "description": description,
            "sourceLine": entry.line_no,
        }

        if canonical_url not in resources:
            host, github_owner = host_metadata(entry.url)
            digest = hashlib.sha1(canonical_url.encode("utf-8")).hexdigest()[:7]
            resources[canonical_url] = {
                "id": stable_ids.get(canonical_url, f"{slugify(entry.name)}-{digest}"),
                "name": entry.name,
                "url": entry.url,
                "canonicalUrl": canonical_url,
                "description": description,
                "tags": list(entry.tags),
                "sections": [],
                "appearances": [],
                "featured": False,
                "host": host,
                "githubOwner": github_owner,
                "order": len(resources),
            }

        resource = resources[canonical_url]
        for label, url in re.findall(
            r"\[([^\]]+)\]\((https://github\.com/[\w.-]+/[\w.-]+)\)", entry.description
        ):
            companions = resource.setdefault("companions", [])
            if not any(link["url"] == url for link in companions):
                companions.append({"name": label, "url": url})
        resource["appearances"].append(appearance)
        if entry.section == "Start Here":
            resource["featured"] = True
        elif entry.section not in resource["sections"]:
            resource["sections"].append(entry.section)

        for tag in entry.tags:
            if tag not in resource["tags"]:
                resource["tags"].append(tag)

        if entry.section != "Start Here" and all(
            item["section"] == "Start Here"
            for item in resource["appearances"][:-1]
        ):
            resource["description"] = description

    ids = [resource["id"] for resource in resources.values()]
    if len(set(ids)) != len(ids) or any(not re.fullmatch(r"[a-z0-9-]+", rid) for rid in ids):
        raise ValueError("Resource IDs must be unique URL-safe slugs")
    rendered_resources: list[dict[str, object]] = []
    section_to_group, groups = capability_lookup(section_order)
    github = load_github_facts(github_path)
    for resource in resources.values():
        key = github_repo_key(str(resource["url"]))
        facts = github["repos"].get(key) if key else None
        if facts:
            resource["github"] = {
                field: facts.get(field)
                for field in ("stars", "pushed", "archived", "fork", "license", "language", "release")
            }
        if not resource["sections"]:
            resource["sections"] = ["Start Here"]
        resource["primarySection"] = resource["sections"][0]
        resource["groups"] = list(
            dict.fromkeys(
                section_to_group[section]
                for section in resource["sections"]
                if section in section_to_group
            )
        )
        resource["duplicateCount"] = len(resource["appearances"])
        rendered_resources.append(resource)

    sections = []
    for title in section_order:
        if title == "Start Here":
            continue
        count = sum(title in resource["sections"] for resource in rendered_resources)
        sections.append(
            {
                "id": slugify(title),
                "title": title,
                "count": count,
                "groupId": section_to_group[title],
            }
        )

    for group in groups:
        group["sectionCount"] = len(group["sections"])
        group["count"] = sum(
            group["id"] in resource["groups"] for resource in rendered_resources
        )

    tags = []
    for tag, description in tag_definitions.items():
        count = sum(tag in resource["tags"] for resource in rendered_resources)
        tags.append({"id": slugify(tag), "name": tag, "description": description, "count": count})

    workflow_data = validate_workflow_data(workflows_path, resources)

    return {
        "meta": {
            "title": "Awesome Defence",
            "source": "README.md",
            "entryCount": len(entries),
            "resourceCount": len(rendered_resources),
            "sectionCount": len(sections),
            "groupCount": len(groups),
            "tagCount": len(tags),
            "featuredCount": sum(bool(resource["featured"]) for resource in rendered_resources),
            "workflowCount": len(workflow_data["workflows"]),
            "workflowSourceCount": len(workflow_data["workflowSources"]),
            "compatibilityCount": len(workflow_data["compatibility"]),
            "directCompatibilityCount": sum(
                edge["evidenceType"] == "direct"
                for edge in workflow_data["compatibility"]
            ),
            "githubFetched": github["fetched"],
            "githubResourceCount": sum("github" in resource for resource in rendered_resources),
            "evidencedResourceCount": len(
                {
                    resource_id
                    for workflow in workflow_data["workflows"]
                    for resource_id in workflow["resourceIds"]
                }
            ),
        },
        "groups": groups,
        "sections": sections,
        "tags": tags,
        "resources": rendered_resources,
        **workflow_data,
    }


def render_catalog(catalog: dict[str, object]) -> str:
    return json.dumps(catalog, indent=2, ensure_ascii=True) + "\n"


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--readme", type=Path, default=Path("README.md"))
    parser.add_argument("--tags", type=Path, default=Path("data/tags.json"))
    parser.add_argument("--workflows", type=Path, default=Path("data/workflows.json"))
    parser.add_argument("--github", type=Path, default=Path("data/github.json"))
    parser.add_argument("--output", type=Path, default=Path("public/catalog.json"))
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()

    expected = render_catalog(build_catalog(args.readme, args.tags, args.workflows, args.github))
    if args.check:
        if not args.output.exists() or args.output.read_text(encoding="utf-8") != expected:
            print(f"Generated catalogue is out of date: {args.output}")
            print("Run: python scripts/build_site_data.py")
            return 1
        print(f"Generated catalogue is current: {args.output}")
        return 0

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(expected, encoding="utf-8")
    catalog = json.loads(expected)
    print(
        f"Wrote {catalog['meta']['resourceCount']} unique resources "
        f"across {catalog['meta']['sectionCount']} sections to {args.output}"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
