# Download COCO 2017 val images (5K images)
wget http://images.cocodataset.org/zips/val2017.zip -P coco/

# Download annotations
wget http://images.cocodataset.org/annotations/annotations_trainval2017.zip -P coco/

# Unzip both
unzip -q coco/val2017.zip -d coco/
unzip -q coco/annotations_trainval2017.zip -d coco/
