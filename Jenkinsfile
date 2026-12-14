pipeline {
    agent any

    options {
        timestamps()
        disableConcurrentBuilds()
        timeout(time: 45, unit: 'MINUTES')
    }

    environment {
        IMAGE_NAME = 'marsys-backend'
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
            }
        }

        stage('Install dependencies') {
            steps {
                sh '''
                    set -eu
                    corepack enable
                    corepack prepare pnpm@10.31.0 --activate
                    pnpm install --frozen-lockfile
                '''
            }
        }

        stage('Generate Prisma client') {
            steps {
                sh 'pnpm exec prisma generate'
            }
        }

        stage('Lint') {
            steps {
                sh 'pnpm lint'
            }
        }

        stage('Unit and integration tests') {
            steps {
                sh 'pnpm exec jest --runInBand'
            }
        }

        stage('Build API') {
            steps {
                sh 'pnpm build'
            }
        }

        stage('Build OCI image') {
            steps {
                sh '''
                    set -eu
                    podman build --target runtime --tag "localhost/${IMAGE_NAME}:${BUILD_NUMBER}" .
                    mkdir -p artifacts
                    podman save --format oci-archive \
                        --output "artifacts/${IMAGE_NAME}-${BUILD_NUMBER}.oci.tar" \
                        "localhost/${IMAGE_NAME}:${BUILD_NUMBER}"
                '''
            }
        }
    }

    post {
        success {
            archiveArtifacts artifacts: "artifacts/${IMAGE_NAME}-${BUILD_NUMBER}.oci.tar", fingerprint: true
        }
        always {
            sh 'podman image rm -f "localhost/${IMAGE_NAME}:${BUILD_NUMBER}" 2>/dev/null || true'
            cleanWs()
        }
    }
}
