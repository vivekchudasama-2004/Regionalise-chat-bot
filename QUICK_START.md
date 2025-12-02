# Health AI Assistant - Quick Start Guide

## 🚀 Getting Started

This guide will help you run the complete Health AI Assistant application with the Flask backend and Next.js frontend.

## Prerequisites

- Python 3.8+ installed
- Node.js 18+ installed
- BioMistral-7B model in `model_4bit` folder

## Step 1: Fix model_loader.py (One-Time Setup)

The `backend/models/model_loader.py` file needs to be completed. Open the file and add this code after line 148 (after `prompt = f"`):

```python
