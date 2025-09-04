# MLP-enhanced YOLOv10 detection with CLIP and FAISS similarity

import cv2
from ultralytics import YOLO
from PIL import Image
import torch
from transformers import CLIPProcessor, CLIPModel
import numpy as np
import faiss
import os
from collections import defaultdict, deque, Counter
from sklearn.cluster import AgglomerativeClustering
from sklearn.preprocessing import StandardScaler
import joblib
import csv
import asyncio
import websockets
import json
import time

# -------- Feature Logger -------- #
class FeatureLogger:
    def __init__(self, file_path="adversarial_data.csv"):
        self.file_path = file_path
        self.header = [
            "top_similarity",
            "AMS",
            "gap_ratio",
            "ambiguous",
            "label_mismatch",
            "not_semantic_consistent",
            "not_detector_consistent",
            "fluctuation_score",
            "clip_text_sim",
            "detector_conf",
            "label"
        ]
        if not os.path.exists(self.file_path):
            with open(self.file_path, "w", newline="") as f:
                writer = csv.writer(f)
                writer.writerow(self.header)

    def log(self, features: list, label: int):
        assert len(features) == 10, "Expected 10 features."
        with open(self.file_path, "a", newline="") as f:
            writer = csv.writer(f)
            writer.writerow(features + [label])

logger = FeatureLogger("adversarial_data.csv")

# Load pretrained models
model_yolo = YOLO("./YOLO_Model/yolov8n.pt")
clip_model = CLIPModel.from_pretrained("openai/clip-vit-base-patch32")
clip_processor = CLIPProcessor.from_pretrained("openai/clip-vit-base-patch32")
clip_model = clip_model.to("cuda" if torch.cuda.is_available() else "cpu")

# Load FAISS indexes and compute centroids
embedding_dir = "./benchmark_embeddings"
faiss_indexes = {}
class_centroids = {}

for file_name in os.listdir(embedding_dir):
    if file_name.endswith(".npy"):
        class_name = file_name.replace(".npy", "").replace("_", " ")
        embeddings = np.load(os.path.join(embedding_dir, file_name)).astype("float32")
        embeddings = embeddings / np.linalg.norm(embeddings, axis=1, keepdims=True)
        dim = embeddings.shape[1]
        index = faiss.IndexFlatIP(dim)
        index.add(embeddings)
        faiss_indexes[class_name] = index
        centroid = np.mean(embeddings, axis=0)
        centroid /= np.linalg.norm(centroid)
        class_centroids[class_name] = centroid

# Cluster class centroids
all_centroids = np.stack(list(class_centroids.values()))
class_names = list(class_centroids.keys())
cluster_model = AgglomerativeClustering(n_clusters=7, metric='cosine', linkage='average')
cluster_labels = cluster_model.fit_predict(all_centroids)
class_to_cluster = {cls: cluster_labels[i] for i, cls in enumerate(class_names)}

# Load MLP and scaler
mlp_model = joblib.load("./MLP/mlp_detector.pkl")
scaler = joblib.load("./MLP/feature_scaler.pkl")

# History trackers
object_history = defaultdict(lambda: deque(maxlen=5))
detector_history = defaultdict(lambda: deque(maxlen=5))
label_count_history = defaultdict(lambda: deque(maxlen=10))

UPLOAD_DIR = "./test_videos"

# ⏳ Wait until at least one file is uploaded
while True:
    files = [f for f in os.listdir(UPLOAD_DIR) if os.path.isfile(os.path.join(UPLOAD_DIR, f))]
    if files:   # at least one file present
        FILE = os.path.join(UPLOAD_DIR, files[0])
        break
    time.sleep(1)   # check every second

print(f"✅ Found uploaded file: {FILE}")

# Video processing
video_path = FILE
# print(video_path)

detection_results=[]


async def pipeline():

    cap = cv2.VideoCapture(video_path)
    print(cap)
    frame_id = 0

    while cap.isOpened():
        print("OPENED")
        ret, frame = cap.read()
        if not ret:
            break

        frame_id += 1
        results = model_yolo.predict(frame, conf=0.25)[0]
        frame_class_counter = Counter()

        for det in results.boxes:
            cls_id = int(det.cls[0])
            detected_label = model_yolo.model.names[cls_id]
            frame_class_counter[detected_label] += 1

            x1, y1, x2, y2 = map(int, det.xyxy[0].tolist())
            crop = frame[y1:y2, x1:x2]

            image = Image.fromarray(cv2.cvtColor(crop, cv2.COLOR_BGR2RGB)).resize((224, 224))
            inputs = clip_processor(images=image, return_tensors="pt").to(clip_model.device)
            with torch.no_grad():
                embedding = clip_model.get_image_features(**inputs)
                embedding = torch.nn.functional.normalize(embedding, p=2, dim=-1).cpu().numpy().astype("float32")

            similarities = {}
            for class_name, index in faiss_indexes.items():
                D, _ = index.search(embedding, k=1)
                similarities[class_name] = D[0][0]

            sorted_sims = sorted(similarities.items(), key=lambda x: x[1], reverse=True)
            top_class, top_similarity = sorted_sims[0]
            detected_similarity = similarities.get(detected_label, 0.0)

            AMS = top_similarity - detected_similarity
            gap_ratio = AMS / top_similarity if top_similarity > 0 else 0.0

            object_key = (round((x1 + x2) / 2, -1), round((y1 + y2) / 2, -1))
            object_history[object_key].append(top_class)
            detector_history[object_key].append(detected_label)

            semantic_consistent = all(c == object_history[object_key][0] for c in object_history[object_key]) if len(object_history[object_key]) >= 3 else True
            detector_consistent = all(c == detector_history[object_key][0] for c in detector_history[object_key]) if len(detector_history[object_key]) >= 3 else True

            ambiguous = sum(1 for lbl, sim in sorted_sims[:5] if sim > 0.80) >= 3
            det_cluster = class_to_cluster.get(detected_label)
            top_cluster = class_to_cluster.get(top_class)
            delta = max(label_count_history[detected_label]) - min(label_count_history[detected_label]) if len(label_count_history[detected_label]) >= 5 else 0

            # CLIP text similarity
            text_inputs = clip_processor(text=[detected_label], return_tensors="pt").to(clip_model.device)
            with torch.no_grad():
                text_emb = clip_model.get_text_features(**text_inputs)
                text_emb = torch.nn.functional.normalize(text_emb, p=2, dim=-1).cpu().numpy()
            clip_text_sim = float(np.dot(embedding, text_emb.T).squeeze())

            features = [
                top_similarity,
                AMS,
                gap_ratio,
                int(ambiguous),
                int(top_class != detected_label),
                int(not semantic_consistent),
                int(not detector_consistent),
                delta,
                clip_text_sim,
                float(det.conf[0])
            ]

            features_scaled = scaler.transform([features])
            prediction = mlp_model.predict(features_scaled)[0]

            # 🔴 Log to CSV with manual label prompt
            # try:
            #     label = int(input(f"[LABEL] Frame {frame_id} | {detected_label} @ ({x1},{y1}) → Label? (0=OK, 1=ADV): "))
            # except:
            #     label = -1  # skip or mark as unknown
            label = int(top_class != detected_label or gap_ratio > 0.2)
            print(f"Logging features: {features} with label: {label}")
            logger.log(features, label)

            if prediction == 1:
                msg = {"frame": frame_id, "status": "ALERT", "label": detected_label, "top_class":top_class}
                print(f"[⚠️ ALERT: Frame {frame_id}] {detected_label} at ({x1}, {y1}) flagged as adversarial")
            else:
                msg = {"frame": frame_id, "status": "OK", "label": detected_label, "top_class":top_class}
                print(f"[✅ OK: Frame {frame_id}] {detected_label} at ({x1}, {y1}) looks consistent")

            await send_message(msg)

            detection_results.append({
                "frame_id": frame_id,
                "true_label": top_class,
                "pred_label": detected_label,
                "confidence": float(det.conf[0]),
                "is_adversarial": (prediction == 1),

                # Extra metrics
                "top_similarity": top_similarity,
                "AMS": AMS,
                "gap_ratio": gap_ratio,
                "ambiguous": int(ambiguous),
                "label_mismatch": int(top_class != detected_label),
                "not_semantic_consistent": int(not semantic_consistent),
                "not_detector_consistent": int(not detector_consistent),
                "fluctuation_score": delta,
                "clip_text_sim": clip_text_sim
            })


        # Per-class fluctuation tracking
        for lbl, count in frame_class_counter.items():
            label_count_history[lbl].append(count)

    cap.release()
    print("✅ Video processed with MLP-based adversarial detection.")

connected_clients = set()
client_connected = asyncio.Event()   # 🔴 event flag

async def handler(websocket):
    connected_clients.add(websocket)
    print("✅ Client connected!")
    client_connected.set()   # 🔴 signal that at least one client is ready
    try:
        async for message in websocket:
            print(f"[CLIENT] {message}")  # optional if client sends data
    finally:
        connected_clients.remove(websocket)
        if not connected_clients:
            client_connected.clear()   # no clients left

async def send_message(message: dict):
    if connected_clients:
        msg = json.dumps(message)
        await asyncio.gather(*[ws.send(msg) for ws in connected_clients])

async def main():
    server = await websockets.serve(handler, "0.0.0.0", 8765)
    print("✅ WebSocket server running at ws://localhost:8765")

    # 🔴 Wait until at least one client connects
    print("⏳ Waiting for a client to connect before starting pipeline...")
    await client_connected.wait()

    # Now run the pipeline
    await pipeline()


if __name__ == "__main__":
    asyncio.run(main())