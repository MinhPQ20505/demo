import React, { useEffect, useRef, useState } from 'react';
import {
	Stage,
	Layer,
	Line,
	Image as KonvaImage,
	Transformer,
	Circle,
} from 'react-konva';

// Modal component
const ZoneModal = ({ zone, onClose }) => {
	if (!zone) return null; // Thêm check này để tránh lỗi

	return (
		<div
			style={{
				position: 'fixed',
				top: '50%',
				left: '50%',
				transform: 'translate(-50%, -50%)',
				backgroundColor: 'white',
				padding: '20px',
				borderRadius: '8px',
				boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
				zIndex: 1000,
			}}>
			<h3>Zone Information</h3>
			<p>ID: {zone.id}</p>
			<div>Points: {zone.points.length / 2}</div>
			<button
				onClick={onClose}
				style={{
					marginTop: '10px',
					padding: '5px 10px',
					backgroundColor: '#f44336',
					color: 'white',
					border: 'none',
					borderRadius: '4px',
					cursor: 'pointer',
				}}>
				Close
			</button>
		</div>
	);
};

// Thêm function để detect vùng màu
const detectColorRegions = (imageElement) => {
	const canvas = document.createElement('canvas');
	const ctx = canvas.getContext('2d');
	canvas.width = imageElement.width;
	canvas.height = imageElement.height;

	ctx.drawImage(imageElement, 0, 0);

	const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const data = imageData.data;

	const regions = [];
	const visited = new Set();

	const isSimilarColor = (pos1, pos2) => {
		const i1 = pos1 * 4;
		const i2 = pos2 * 4;
		const threshold = 50; // Tăng độ chênh lệch màu cho phép

		// Thêm kiểm tra alpha channel
		const alphaThreshold = 50;
		if (Math.abs(data[i1 + 3] - data[i2 + 3]) > alphaThreshold) {
			return false;
		}

		return (
			Math.abs(data[i1] - data[i2]) < threshold &&
			Math.abs(data[i1 + 1] - data[i2 + 1]) < threshold &&
			Math.abs(data[i1 + 2] - data[i2 + 2]) < threshold
		);
	};

	const floodFill = (startPos) => {
		const points = [];
		const queue = [startPos];
		visited.add(startPos);

		while (queue.length > 0) {
			const pos = queue.pop();
			const x = pos % canvas.width;
			const y = Math.floor(pos / canvas.width);
			points.push(x, y);

			// Check 4 hướng xung quanh pixel
			const neighbors = [
				pos - canvas.width, // trên
				pos + canvas.width, // dưới
				pos - 1, // trái
				pos + 1, // phải
			];

			for (const neighbor of neighbors) {
				if (
					!visited.has(neighbor) &&
					neighbor >= 0 &&
					neighbor < data.length / 4 &&
					isSimilarColor(pos, neighbor)
				) {
					queue.push(neighbor);
					visited.add(neighbor);
				}
			}
		}

		return points;
	};

	// Quét qua từng pixel
	for (let i = 0; i < data.length / 4; i++) {
		if (!visited.has(i)) {
			const region = floodFill(i);
			if (region.length > 100) {
				// Bỏ qua vùng quá nhỏ
				regions.push(region);
			}
		}
	}

	return regions;
};

const MapEditor = () => {
	// Move all state declarations to the top
	const [shapes, setShapes] = useState([]);
	const [selectedId, setSelectedId] = useState(null);
	const [mode, setMode] = useState(null);
	const [points, setPoints] = useState([]);
	const [selectedPoint, setSelectedPoint] = useState(null);
	const [showModal, setShowModal] = useState(false);
	const [sensitivity, setSensitivity] = useState(30);
	const imageRef = useRef(null);
	const trRef = useRef();

	// Move URLImage inside MapEditor
	const URLImage = ({ src, onLoad }) => {
		const [image, setImage] = useState(null);

		useEffect(() => {
			const img = new window.Image();
			img.src = src;
			img.onload = () => {
				setImage(img);
				if (imageRef) {
					imageRef.current = img;
				}
			};
		}, [src, onLoad]);

		return image ? (
			<KonvaImage image={image} width={1000} height={800} />
		) : null;
	};

	const handleStageMouseDown = (e) => {
		if (mode !== 'draw') return;

		const stage = e.target.getStage();
		const point = stage.getPointerPosition();
		setPoints([...points, point.x, point.y]);
	};

	const handleCompleteDrawing = () => {
		if (mode !== 'draw' || points.length < 4) return;

		// Tự động đóng polygon bằng cách thêm điểm đầu tiên vào cuối
		const newPoints = [...points, points[0], points[1]];

		const newShape = {
			id: `shape${Date.now()}`,
			points: newPoints,
			type: 'polygon',
		};

		setShapes([...shapes, newShape]);
		setPoints([]);
		setMode(null);
	};

	const handleCancel = () => {
		setMode(null);
		setPoints([]);
	};

	const handlePointDragMove = (e, index) => {
		const pos = e.target.position();
		const newPoints = [...points];
		newPoints[index * 2] = pos.x;
		newPoints[index * 2 + 1] = pos.y;
		setPoints(newPoints);
	};

	const handleShapePointDragMove = (shape, index, e) => {
		const pos = e.target.position();
		const newPoints = [...shape.points];
		newPoints[index * 2] = pos.x;
		newPoints[index * 2 + 1] = pos.y;

		setShapes((prev) =>
			prev.map((s) => (s.id === shape.id ? { ...s, points: newPoints } : s))
		);
	};

	const handleDelete = () => {
		setShapes((prev) => prev.filter((shape) => shape.id !== selectedId));
		setSelectedId(null);
	};

	const handleExport = () => {
		const data = JSON.stringify(shapes, null, 2);
		const blob = new Blob([data], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.download = 'zones.json';
		a.href = url;
		a.click();
	};

	const handleImageLoad = (regions) => {
		// Chuyển đổi regions thành shapes
		const newShapes = regions.map((points, index) => ({
			id: `shape${Date.now()}_${index}`,
			points: points,
			type: 'polygon',
		}));

		setShapes(newShapes);
	};

	// Thêm hàm xử lý detect cho vùng đã chọn
	const handleDetectZone = () => {
		if (!selectedId || !imageRef.current) return;

		const selectedShape = shapes.find((s) => s.id === selectedId);
		if (!selectedShape) return;

		const canvas = document.createElement('canvas');
		const ctx = canvas.getContext('2d');
		canvas.width = imageRef.current.width;
		canvas.height = imageRef.current.height;

		// Vẽ ảnh gốc
		ctx.drawImage(imageRef.current, 0, 0);

		// Tìm boundary của shape hiện tại
		let minX = Math.min(...selectedShape.points.filter((_, i) => i % 2 === 0));
		let maxX = Math.max(...selectedShape.points.filter((_, i) => i % 2 === 0));
		let minY = Math.min(...selectedShape.points.filter((_, i) => i % 2 === 1));
		let maxY = Math.max(...selectedShape.points.filter((_, i) => i % 2 === 1));

		// Thêm padding
		const padding = 5;
		minX = Math.max(0, Math.floor(minX) - padding);
		minY = Math.max(0, Math.floor(minY) - padding);
		maxX = Math.min(canvas.width, Math.ceil(maxX) + padding);
		maxY = Math.min(canvas.height, Math.ceil(maxY) + padding);

		// Lấy data trong vùng đã chọn
		const imageData = ctx.getImageData(minX, minY, maxX - minX, maxY - minY);
		const data = imageData.data;

		// Tìm các điểm boundary
		const boundaryPoints = [];
		const cellSize = 5; // Kích thước grid để tìm boundary

		// Quét theo grid để tìm boundary
		for (let angle = 0; angle < 360; angle += 5) {
			const radius =
				Math.sqrt(Math.pow(maxX - minX, 2) + Math.pow(maxY - minY, 2)) / 2;
			const centerX = (maxX + minX) / 2;
			const centerY = (maxY + minY) / 2;

			const x = centerX + radius * Math.cos((angle * Math.PI) / 180);
			const y = centerY + radius * Math.sin((angle * Math.PI) / 180);

			// Kiểm tra từ điểm trung tâm ra ngoài
			let foundBoundary = false;
			for (let r = 0; r <= radius && !foundBoundary; r += cellSize) {
				const checkX = Math.round(
					centerX + r * Math.cos((angle * Math.PI) / 180)
				);
				const checkY = Math.round(
					centerY + r * Math.sin((angle * Math.PI) / 180)
				);

				if (checkX < minX || checkX >= maxX || checkY < minY || checkY >= maxY)
					continue;

				const i = ((checkY - minY) * (maxX - minX) + (checkX - minX)) * 4;
				const pixel = [data[i], data[i + 1], data[i + 2]];

				// Kiểm tra nếu là viền đen
				if (pixel[0] < 50 && pixel[1] < 50 && pixel[2] < 50) {
					boundaryPoints.push(checkX, checkY);
					foundBoundary = true;
				}
			}
		}

		// Làm mịn boundary bằng cách thêm điểm trung gian
		const smoothBoundary = [];
		for (let i = 0; i < boundaryPoints.length; i += 2) {
			smoothBoundary.push(boundaryPoints[i], boundaryPoints[i + 1]);

			// Thêm điểm trung gian
			if (i < boundaryPoints.length - 2) {
				const x1 = boundaryPoints[i];
				const y1 = boundaryPoints[i + 1];
				const x2 = boundaryPoints[i + 2];
				const y2 = boundaryPoints[i + 3];

				smoothBoundary.push((x1 + x2) / 2, (y1 + y2) / 2);
			}
		}

		// Cập nhật shape với boundary mới
		if (smoothBoundary.length > 4) {
			setShapes((prev) =>
				prev.map((s) =>
					s.id === selectedId ? { ...s, points: smoothBoundary } : s
				)
			);
		}
	};

	return (
		<div>
			<div style={{ marginBottom: 10 }}>
				<label>
					Độ nhạy màu:
					<input
						type='range'
						min='10'
						max='100'
						value={sensitivity}
						onChange={(e) => setSensitivity(Number(e.target.value))}
					/>
					{sensitivity}
				</label>
				<button
					onClick={() => {
						setMode('draw');
						setPoints([]);
					}}
					style={{
						background: mode === 'draw' ? '#ddd' : '#fff',
						padding: '8px 16px',
						marginRight: '8px',
					}}>
					✏️ Draw Zone
				</button>

				{mode === 'draw' && (
					<>
						<button
							onClick={handleCompleteDrawing}
							disabled={points.length < 4}
							style={{
								marginRight: '8px',
								padding: '8px 16px',
								background: points.length >= 4 ? '#4CAF50' : '#ddd',
								color: points.length >= 4 ? 'white' : '#666',
							}}>
							✅ Complete Drawing
						</button>
						<button
							onClick={handleCancel}
							style={{
								marginRight: '8px',
								padding: '8px 16px',
							}}>
							❌ Cancel
						</button>
					</>
				)}

				<button
					onClick={handleDelete}
					disabled={!selectedId}
					style={{ marginRight: '8px', padding: '8px 16px' }}>
					🗑️ Delete
				</button>
				<button onClick={handleExport} style={{ padding: '8px 16px' }}>
					💾 Export
				</button>
				{selectedId && (
					<button
						onClick={handleDetectZone}
						style={{
							marginRight: '8px',
							padding: '8px 16px',
							background: '#4CAF50',
							color: 'white',
						}}>
						🔍 Detect Selected Zone
					</button>
				)}
			</div>
			<Stage
				width={1000}
				height={800}
				onMouseDown={handleStageMouseDown}
				style={{ border: '1px solid #999' }}>
				<Layer>
					<URLImage
						src='/sodo_sankhau2.jpg'
						listening={false}
						onLoad={handleImageLoad}
					/>

					{shapes.map((shape) => (
						<React.Fragment key={shape.id}>
							<Line
								id={shape.id}
								points={shape.points}
								closed={true}
								fill='rgba(0, 150, 255, 0.3)'
								stroke='blue'
								strokeWidth={2}
								draggable
								onClick={(e) => {
									e.cancelBubble = true;
									setSelectedId(shape.id);
									setShowModal(true);
								}}
								onDragEnd={(e) => {
									const node = e.target;
									const newPoints = node.points();
									setShapes((prev) =>
										prev.map((s) =>
											s.id === shape.id ? { ...s, points: newPoints } : s
										)
									);
								}}
							/>
							{selectedId === shape.id &&
								Array.from({ length: shape.points.length / 2 }).map((_, i) => (
									<Circle
										key={i}
										x={shape.points[i * 2]}
										y={shape.points[i * 2 + 1]}
										radius={6}
										fill='white'
										stroke='blue'
										draggable
										onDragMove={(e) => handleShapePointDragMove(shape, i, e)}
									/>
								))}
						</React.Fragment>
					))}

					{points.length > 0 && (
						<>
							<Line
								points={points}
								stroke='blue'
								strokeWidth={2}
								dash={[5, 5]}
								closed={false}
								fill='rgba(0, 150, 255, 0.3)'
							/>
							{Array.from({ length: points.length / 2 }).map((_, i) => (
								<Circle
									key={i}
									x={points[i * 2]}
									y={points[i * 2 + 1]}
									radius={6}
									fill='white'
									stroke='blue'
									draggable
									onDragMove={(e) => handlePointDragMove(e, i)}
								/>
							))}
						</>
					)}
				</Layer>
			</Stage>

			{showModal && selectedId && (
				<ZoneModal
					zone={shapes.find((s) => s.id === selectedId) || null}
					onClose={() => {
						setShowModal(false);
						setSelectedId(null); // Thêm dòng này
					}}
				/>
			)}
		</div>
	);
};

export default MapEditor;
