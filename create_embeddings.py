# Step 1: Load Benchmark Embeddings from COCO Dataset

import os
import json
import numpy as np
from tqdm import tqdm
from PIL import Image
from pycocotools.coco import COCO
from transformers import CLIPProcessor, CLIPModel
import torch

# Load CLIP model
model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
device = "cuda" if torch.cuda.is_available() else "cpu"
model = model.to(device)

# Paths
coco_img_dir = "./coco/val2017"  # change this
coco_ann_path = "./coco/annotations/instances_val2017.json"  # change this

# Load COCO dataset
coco = COCO(coco_ann_path)

def create_embeddings():

    # Target categories to build benchmark for
    target_classes = ["stop sign", "sports ball", "person", "backpack", "car","truck","fire hydrant","bus"]
    class_name_to_id = {cat["name"]: cat["id"] for cat in coco.loadCats(coco.getCatIds())}

    # Output structure
    benchmark_embeddings = {}

    # Loop over each class
    for class_name in target_classes:
        cat_id = class_name_to_id[class_name]
        img_ids = coco.getImgIds(catIds=cat_id)
        embeddings = []
        count = 0

        for img_id in tqdm(img_ids, desc=f"Processing {class_name}"):
            img_info = coco.loadImgs(img_id)[0]
            img_path = os.path.join(coco_img_dir, img_info["file_name"])
            img = Image.open(img_path).convert("RGB")

            ann_ids = coco.getAnnIds(imgIds=img_id, catIds=cat_id, iscrowd=None)
            anns = coco.loadAnns(ann_ids)

            for ann in anns:
                x, y, w, h = ann["bbox"]
                crop = img.crop((x, y, x + w, y + h)).resize((224, 224))

                inputs = processor(images=crop, return_tensors="pt").to(device)
                with torch.no_grad():
                    embedding = model.get_image_features(**inputs)
                    embedding = torch.nn.functional.normalize(embedding, p=2, dim=-1)
                    embeddings.append(embedding.cpu().numpy().squeeze())
                    count += 1

                if count >= 30:  # Limit number of samples per class
                    break
            if count >= 30:
                break

        benchmark_embeddings[class_name] = np.array(embeddings)

    # Save embeddings to disk
    os.makedirs("benchmark_embeddings", exist_ok=True)
    for class_name, embs in benchmark_embeddings.items():
        np.save(f"benchmark_embeddings/{class_name.replace(' ', '_')}.npy", embs)

    print("✅ Step 1 complete: Benchmark embeddings saved.")

create_embeddings()