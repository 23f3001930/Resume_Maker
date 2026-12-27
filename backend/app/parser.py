import re
from pathlib import Path
from urllib.parse import unquote, urlparse
from pypdf import PdfReader
from docx import Document

HEADINGS = {
    "education": ["education", "academic background", "qualifications"],
    "projects": ["projects", "personal projects", "academic projects"],
    "experience": ["experience", "work experience", "internship", "employment"],
    "certifications": ["certifications", "certificates", "courses", "licenses"],
    "skills": ["skills", "technical skills", "technologies"],
    "achievements": ["achievements", "awards", "honors", "hackathons"],
}

SECTION_NAMES = {
    "about": {"about me", "summary", "professional summary", "profile", "career objective", "objective"},
    "education": {"education", "academic background", "qualifications"},
    "certificates": {"certificates", "certifications", "courses", "licenses", "certificates and certifications"},
    "projects": {"projects", "personal projects", "academic projects"},
    "experience": {"experience", "work experience", "internship", "internships", "employment", "internships and work experience"},
    "skills": {"skills", "technical skills", "technologies", "technical and other skills"},
    "achievements": {"achievements", "awards", "honors", "hackathons"},
    "publications": {"publications", "research", "research experience"},
    "volunteer": {"volunteer experience", "volunteering"},
    "languages": {"languages"},
}

MONTH_NAME = r"(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:tember)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)"
DATE_VALUE = rf"(?:19|20)\d{{2}}|{MONTH_NAME}\s+\d{{4}}"
DATE_RANGE = re.compile(rf"({DATE_VALUE})\s*[–—-]\s*({DATE_VALUE}|present|expected|current)", re.I)

def extract_text(path: str) -> str:
    suffix = Path(path).suffix.lower()
    if suffix == ".pdf":
        reader = PdfReader(path)
        parts = []
        for page in reader.pages:
            text_runs = []
            def capture_text(text, cm, tm, font, size):
                if text.strip():
                    text_runs.append((float(tm[4]), float(tm[5]), text.strip()))
            parts.append(page.extract_text(visitor_text=capture_text) or "")
            page_links = []
            for annotation in page.get("/Annots", []):
                obj = annotation.get_object()
                action = obj.get("/A", {})
                uri = action.get("/URI") if action else None
                rect = obj.get("/Rect")
                if uri and rect:
                    page_links.append((float(rect[3]), float(rect[0]), float(rect[2]), str(uri)))
            if page_links:
                top_links = sorted((link for link in page_links if link[0] >= float(page.mediabox.height) * 0.88), key=lambda link: link[1])
                other_links = sorted((link for link in page_links if link[0] < float(page.mediabox.height) * 0.88), key=lambda link: -link[0])
                if top_links:
                    parts.append("RESUMEFORGE_CONTACT_LINKS: " + " | ".join(link[3] for link in top_links))
                known_link_labels = {"portfolio", "github", "linkedin", "view certificate", "watch video", "watch", "videos", "github project", "certificate"}
                for top, x0, x1, uri in sorted(page_links, key=lambda link: -link[0]):
                    candidates = [run for run in text_runs if abs(run[1] - top) < 16]
                    labeled_candidates = [run for run in candidates if re.sub(r"\s+", " ", run[2]).strip().lower() in known_link_labels]
                    label = min(labeled_candidates or candidates, key=lambda run: abs(run[1] - top) + 0.1 * min(abs(run[0] - x0), abs(run[0] - x1)), default=(0, 0, ""))[2]
                    normalized_label = re.sub(r"\s+", " ", label).strip()
                    if normalized_label.lower() in {"watch", "videos"}:
                        normalized_label = "Watch video"
                    parts.append(f"RESUMEFORGE_LINK|||{normalized_label}|||{uri}|||{top}")
        return "\n".join(parts)
    if suffix == ".docx":
        doc = Document(path)
        parts = [p.text for p in doc.paragraphs]
        parts.extend(str(rel.target_ref) for rel in doc.part.rels.values() if rel.reltype.endswith("/hyperlink"))
        return "\n".join(parts)
    raise ValueError("Only PDF and DOCX files are supported.")

def _heading(line: str) -> str | None:
    normalized = re.sub(r"[^a-z ]", "", line.lower()).strip()
    normalized = re.sub(r"\s+", " ", normalized)
    return next((key for key, aliases in SECTION_NAMES.items() if normalized in aliases), None)

def _split_sections(text: str) -> tuple[list[str], dict[str, list[str]]]:
    before: list[str] = []
    sections: dict[str, list[str]] = {}
    current: str | None = None
    for raw in text.replace("\r", "\n").splitlines():
        line = re.sub(r"\s+", " ", raw).strip(" \t|•·")
        if not line:
            continue
        if re.match(r"https?://|RESUMEFORGE_CONTACT_LINKS:|RESUMEFORGE_LINK\|\|\|", line, flags=re.I):
            continue
        heading = _heading(line)
        if heading:
            current = heading
            sections.setdefault(current, [])
        elif current:
            sections.setdefault(current, []).append(line)
        else:
            before.append(line)
    return before, sections

def _split_dates(line: str) -> tuple[str, str, str]:
    match = DATE_RANGE.search(line)
    if not match:
        return line.strip(), "", ""
    title = (line[:match.start()] + line[match.end():]).strip(" -–—|,·")
    return title, match.group(1), match.group(2)

def _github_repo_slug(url: str) -> str | None:
    parsed = urlparse(url)
    if (parsed.hostname or "").lower() != "github.com":
        return None
    parts = [unquote(part).lower() for part in parsed.path.strip("/").split("/") if part]
    if len(parts) < 2 or parts[1] in {"issues", "pulls", "settings", "actions", "wiki"}:
        return None
    return re.sub(r"[^a-z0-9]+", " ", parts[1]).strip()

def _match_project_for_repo(projects: list[dict[str, str]], url: str) -> dict[str, str] | None:
    slug = _github_repo_slug(url)
    if not slug:
        return None
    slug_terms = set(slug.split())
    candidates: list[tuple[int, dict[str, str]]] = []
    for entry in projects:
        description = " ".join((entry.get("Project title", ""), entry.get("Project category", ""), entry.get("Project description", ""))).lower()
        normalized = re.sub(r"[^a-z0-9]+", " ", description)
        terms = set(normalized.split())
        score = len(slug_terms & terms)
        if "tds" in slug_terms and ("tools in data science" in description or "data science" in description):
            score += 4
        if "co2" in slug_terms and ("emissions" in description or "emission" in description):
            score += 4
        if "mongo" in slug_terms and ("notes" in description or "mongodb" in description):
            score += 4
        if score:
            candidates.append((score, entry))
    if not candidates:
        return None
    candidates.sort(key=lambda item: item[0], reverse=True)
    if len(candidates) > 1 and candidates[0][0] == candidates[1][0]:
        return None
    return candidates[0][1]

def parse_resume(text: str) -> dict:
    """Turn common resume text into editable ResumeMaker form fields."""
    before, blocks = _split_sections(text)
    all_text = "\n".join([*before, *(line for lines in blocks.values() for line in lines)])
    email_match = re.search(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", all_text)
    phone_match = re.search(r"(?:\+?\d[\d ()-]{7,}\d)", all_text)
    url_values = re.findall(r"https?://[^\s|)>,]+", text, flags=re.I)
    url_values = [value.rstrip(".,;]") for value in url_values]
    contact_match = re.search(r"RESUMEFORGE_CONTACT_LINKS:\s*(.*)", text, flags=re.I)
    contact_urls = re.findall(r"https?://[^\s|)>,]+", contact_match.group(1)) if contact_match else []
    link_items = [
        {"label": label.strip(), "url": url.strip(), "y": float(y)}
        for label, url, y in re.findall(r"RESUMEFORGE_LINK\|\|\|([^|]*)\|\|\|([^|\s]+)\|\|\|([\d.]+)", text, flags=re.I)
    ]

    name = ""
    for line in before:
        candidate = re.split(r"\s*[|•]\s*", line)[0].strip()
        if candidate and not re.search(r"@|https?://|\d{5,}", candidate) and len(candidate) < 90:
            name = candidate
            break

    contact_text = "\n".join(before)
    contact_segments = [part.strip() for part in re.split(r"[|\n]", contact_text) if part.strip()]
    location = next((part for part in reversed(contact_segments[-10:]) if "," in part and len(part) < 90 and not re.search(r"@|https?://|\d{6,}|about:blank|\b\d{1,2}/\d{1,2}/\d{2,4}\b", part, flags=re.I)), "")
    links = {"Portfolio URL": "", "LinkedIn URL": "", "GitHub URL": "", "Personal website": ""}
    for url in (contact_urls or url_values):
        lower = url.lower()
        if "linkedin.com" in lower and not links["LinkedIn URL"]:
            links["LinkedIn URL"] = url
        elif "github.com" in lower and not links["GitHub URL"]:
            links["GitHub URL"] = url
        elif ("github.io" in lower or "portfolio" in lower or "vercel.app" in lower or "netlify.app" in lower) and not links["Portfolio URL"]:
            links["Portfolio URL"] = url
        elif contact_urls and url == contact_urls[0] and not links["Portfolio URL"]:
            links["Portfolio URL"] = url

    summary = " ".join(blocks.get("about", [])).strip()
    sections: dict[str, list[dict[str, str]]] = {}

    education: list[dict[str, str]] = []
    for line in blocks.get("education", []):
        title, start, end = _split_dates(line)
        if not title:
            continue
        degree = title
        qualification = ""
        degree_match = re.match(r"^(Diploma|B\.?\s*E\.?|B\.?Tech\.?|M\.?\s*E\.?|M\.?Tech\.?|Bachelor(?:'s)?|Master(?:'s)?|Ph\.?D\.?)\s+(?:in\s+)?(.+)$", title, re.I)
        if degree_match:
            degree, qualification = degree_match.group(1).strip(), degree_match.group(2).strip()
        entry = {"Degree": degree, "Qualification": qualification, "Start date": start, "End date / Expected graduation": end, "Description": ""}
        if education and not start and ("," in title or len(title) < 80):
            education[-1]["University / Institute name"] = title.split(",", 1)[0].strip()
            education[-1]["Location"] = title.split(",", 1)[1].strip() if "," in title else ""
        else:
            education.append(entry)
    if education:
        sections["education"] = education

    certificates = []
    for line in blocks.get("certificates", []):
        line = re.sub(r"\bview certificate\b", "", line, flags=re.I).strip(" -–—|")
        parts = [part.strip() for part in re.split(r"\s+[—–]\s+|\s+-\s+", line) if part.strip()]
        if line:
            certificates.append({"Certificate name": parts[0], "Issuing organisation": parts[-1] if len(parts) > 1 else ""})
    certificate_urls = [item["url"] for item in link_items if item["label"].lower() == "view certificate"]
    if not certificate_urls:
        certificate_urls = [url for url in url_values if "drive.google.com" in url.lower()]
    for index, entry in enumerate(certificates):
        if index < len(certificate_urls):
            entry["Certificate URL"] = certificate_urls[index]
    if certificates:
        sections["certificates"] = certificates

    projects: list[dict[str, str]] = []
    category_pattern = re.compile(r"^(.+?)\s+([A-Z][A-Z0-9 /&-]{1,28})$")
    for line in blocks.get("projects", []):
        if re.fullmatch(r"(?:watch(?:\s+videos?)?|videos?|github project|live demo|documentation)", line, flags=re.I):
            continue
        clean = re.sub(r"\s+(Watch(?:\s+videos?)?|GitHub project|Live demo)$", "", line, flags=re.I).strip()
        category = category_pattern.match(clean)
        if category and len(clean) < 130:
            projects.append({"Project title": category.group(1).strip(), "Project category": category.group(2).strip()})
        elif projects:
            prior = projects[-1].get("Project description", "")
            projects[-1]["Project description"] = f"{prior} {clean}".strip()
        elif clean:
            projects.append({"Project title": clean[:100], "Project description": clean})
    if projects:
        project_links = [item for item in link_items if item["label"].lower() in {"watch video", "watch videos", "github project"}]
        if project_links:
            for entry, item in zip(projects, project_links):
                field = "GitHub repository link" if item["label"].lower() == "github project" else "Demo video link"
                entry[field] = item["url"]
        else:
            repo_urls = list(dict.fromkeys(url for url in url_values if _github_repo_slug(url)))
            for url in repo_urls:
                matched_project = _match_project_for_repo(projects, url)
                if matched_project and not matched_project.get("GitHub repository link"):
                    matched_project["GitHub repository link"] = url
        sections["projects"] = projects

    experiences: list[dict[str, str]] = []
    for line in blocks.get("experience", []):
        has_certificate = bool(re.search(r"\bcertificate\s*$", line, flags=re.I))
        line_without_certificate = re.sub(r"\bcertificate\s*$", "", line, flags=re.I).strip(" -–—|")
        clean, start, end = _split_dates(line_without_certificate)
        parts = [part.strip() for part in re.split(r"\s+[—–]\s+|\s+-\s+", clean) if part.strip()]
        if not clean:
            continue
        if has_certificate and not start:
            experiences.append({"Job title / Role": clean, "Organisation name": "", "Employment type": "Internship", "Start date": "", "End date": ""})
            continue
        if start or not experiences:
            employment_types = {"internship", "full time", "full-time", "part time", "part-time", "contract", "temporary", "freelance", "apprenticeship"}
            employment_type = next((part for part in parts[1:] if re.sub(r"\s+", " ", re.sub(r"[^a-z -]", "", part.lower())).strip() in employment_types), "")
            organization = next((part for part in parts[1:] if part != employment_type), "")
            experiences.append({"Job title / Role": parts[0], "Organisation name": organization, "Employment type": employment_type, "Start date": start, "End date": end})
        else:
            experiences[-1]["Responsibilities"] = (experiences[-1].get("Responsibilities", "") + " " + clean).strip()
    experience_links = [item for item in link_items if item["label"].lower() == "certificate"]
    for entry, item in zip(experiences, experience_links):
        entry["Internship certificate link"] = item["url"]
    if experiences:
        sections["experience"] = experiences

    skills: dict[str, str] = {}
    skill_fields = {
        "programming languages": "Programming languages",
        "frameworks & libraries": "Frameworks and libraries",
        "frameworks and libraries": "Frameworks and libraries",
        "databases": "Databases",
        "tools & platforms": "Tools and platforms",
        "tools and platforms": "Tools and platforms",
        "backend & security": "Backend technologies",
        "backend technologies": "Backend technologies",
        "data & ai": "Data science and AI",
        "data science and ai": "Data science and AI",
        "soft skills": "Soft skills",
    }
    for line in blocks.get("skills", []):
        if "@" in line or "|" in line or re.search(r"(?:\+?\d[\d ()-]{7,}\d)", line):
            continue
        if ":" in line:
            label, value = line.split(":", 1)
            normalized_label = re.sub(r"\s+", " ", label.strip().lower())
            skills[skill_fields.get(normalized_label, "Other skills")] = value.strip()
        elif line:
            skills["Other skills"] = (skills.get("Other skills", "") + ", " + line).strip(", ")
    if skills:
        sections["skills"] = [skills]

    achievements = [{"Achievement title": line} for line in blocks.get("achievements", []) if line]
    if achievements:
        sections["achievements"] = achievements
    if summary:
        sections["about"] = [{"Professional introduction": summary}]

    personal = {
        "Full name": name,
        "Phone number": phone_match.group(0).strip() if phone_match else "",
        "Email": email_match.group(0) if email_match else "",
        "Location (City, Country)": location,
        **links,
    }
    return {
        "data": {"personal": personal, "summary": summary, "sections": sections},
        "openSections": [key for key, entries in sections.items() if key != "about" and entries],
        "warnings": ["Imported details are suggestions. Review every field before saving.", "Only text-based PDFs and DOCX files can be read; scanned image PDFs need OCR."],
    }

def suggest_sections(text: str) -> dict:
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    result = {key: [] for key in HEADINGS}
    current = None
    for line in lines:
        normalized = re.sub(r"[^a-z ]", "", line.lower()).strip()
        matched = next((key for key, names in HEADINGS.items() if normalized in names), None)
        if matched:
            current = matched
        elif current:
            result[current].append(line)
    urls = re.findall(r"https?://[^\s)]+", text)
    emails = re.findall(r"[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}", text)
    phones = re.findall(r"(?:\+?\d[\d ()-]{7,}\d)", text)
    return {"sections": result, "links": urls, "emails": emails, "phones": phones,
            "notice": "Suggestions only. Review and confirm every extracted field."}
