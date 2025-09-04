from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.utils import secure_filename
import os

app = Flask(__name__)
CORS(app)

UPLOAD_DIR="./test_videos"

@app.route("/upload_video",methods=['POST'])
def upload_video():

    if request.method == 'POST':

        if not 'file' in request.files:
            return jsonify("No file selected"), 400
        
        uploaded_file = request.files.get('file')

        print(f"Uploaded file {uploaded_file.filename}")

        if uploaded_file.filename == '':
            return jsonify("Invalid filename"), 400
        
        # filename = uploaded_file.filename

        if not uploaded_file.filename.endswith(".mp4"):
            return jsonify("Wrong file format"), 400
        
        secure_name = secure_filename(filename=uploaded_file.filename)
        uploaded_file.save( os.path.join(UPLOAD_DIR, secure_name) )

        return jsonify("Successfully uploaded"), 200

if __name__=="__main__":
    app.run(debug=True)
